const mongoose = require('mongoose');
const User = require('../models/Users');
const Classes = require('../models/Classes');
const ExamClasses = require('../models/ExamClasses');
const Attendances = require('../models/Attendances');
const { dateKeyInVN, todayInVN } = require('./attendance');
const { isInvigilatorRole } = require('./role');

// ngày thi của lớp thi (startTime và endTime luôn cùng một ngày), dạng YYYY-MM-DD theo giờ VN
const examDateKey = (room) => dateKeyInVN(room.startTime);

// lớp thi đã qua ngày thi thì coi như đã điểm danh
const isPastExam = (room) => examDateKey(room) < todayInVN();

// mã phòng thi để hiển thị, room.roomId cần populate
const roomCodeOf = (room) => room.roomId?.code ?? '';

// lớp thi bị khóa (không sửa, không xóa) khi đã có phiên điểm danh hoặc đã qua ngày thi
const getLockedExamCodes = async (classId, rooms = []) => {
    const attended = await Attendances.distinct('examCode', { classId, examCode: { $ne: null } });
    return new Set([...attended, ...rooms.filter(isPastExam).map(r => r.examCode)]);
};

// phòng còn lớp thi chưa khóa thì không được giảm sức chứa / tắt hoạt động (examCode duy nhất toàn hệ thống)
const hasUnlockedExamInRoom = async (roomId) => {
    const exams = await ExamClasses.find({ 'rooms.roomId': roomId }).select('rooms.examCode rooms.roomId rooms.startTime');
    const codes = exams.flatMap(exam => exam.rooms
        .filter(r => String(r.roomId) === String(roomId) && !isPastExam(r))
        .map(r => r.examCode));
    if (codes.length === 0) return false;
    const attended = await Attendances.distinct('examCode', { examCode: { $in: codes } });
    return attended.length < codes.length;
};

// khoảng thời gian thi dạng [start, end): start lớp này = end lớp kia thì không trùng
const overlaps = (a, b) => a.startTime < b.endTime && b.startTime < a.endTime;

const sharedIds = (a = [], b = []) => {
    const set = new Set(a.map(String));
    return [...new Set(b.map(String))].filter(id => set.has(id));
};

const MAX_LISTED = 5;
const listLabels = (labels) => (labels.length > MAX_LISTED
    ? `${labels.slice(0, MAX_LISTED).join(', ')} và ${labels.length - MAX_LISTED} người khác`
    : labels.join(', '));

// xung đột lịch của các lớp thi chưa khóa: cùng phòng / cán bộ coi thi / sinh viên có thời gian giao nhau
// so với các lớp thi khác trong rows và lớp thi của các lớp học khác rows:
// [{ examCode, roomId, startTime: Date, endTime: Date, invigilators, students }], roomMap: id -> Room
// trả về [{ index, message }] theo chỉ số trong rows
const findExamConflicts = async ({ classId, rows, lockedCodes, roomMap }) => {
    const pending = rows.filter(r => !lockedCodes.has(r.examCode));
    if (pending.length === 0) return [];

    const minStart = new Date(Math.min(...pending.map(r => r.startTime)));
    const maxEnd = new Date(Math.max(...pending.map(r => r.endTime)));
    const others = await ExamClasses.find({
        classId: { $ne: classId },
        rooms: { $elemMatch: { startTime: { $lt: maxEnd }, endTime: { $gt: minStart } } }
    }).populate('classId', 'classCode');
    const otherRooms = others.flatMap(exam => exam.rooms.map(r => ({
        examCode: r.examCode,
        roomId: r.roomId,
        startTime: r.startTime,
        endTime: r.endTime,
        invigilators: r.invigilators,
        students: r.students,
        classCode: exam.classId?.classCode
    })));

    const found = [];
    rows.forEach((a, index) => {
        if (lockedCodes.has(a.examCode)) return;
        const candidates = [...rows.filter((_, j) => j !== index), ...otherRooms];
        for (const b of candidates) {
            if (!overlaps(a, b)) continue;
            const where = b.classCode ? `lớp thi ${b.examCode} (lớp ${b.classCode})` : `lớp thi ${b.examCode}`;
            if (String(a.roomId) === String(b.roomId)) {
                found.push({ index, message: `phòng ${roomMap.get(String(a.roomId))?.code ?? ''} trùng lịch với ${where}` });
            }
            const invigilators = sharedIds(a.invigilators, b.invigilators);
            if (invigilators.length) found.push({ index, kind: 'invigilator', ids: invigilators, where });
            const students = sharedIds(a.students, b.students);
            if (students.length) found.push({ index, kind: 'student', ids: students, where });
        }
    });

    const userIds = [...new Set(found.flatMap(f => f.ids || []))];
    const users = userIds.length ? await User.find({ _id: { $in: userIds } }).select('name code') : [];
    const userMap = new Map(users.map(u => [String(u._id), u]));
    return found.map(f => {
        if (!f.kind) return f;
        if (f.kind === 'invigilator') {
            const names = f.ids.map(id => userMap.get(id)?.name ?? id);
            return { index: f.index, message: `cán bộ coi thi ${listLabels(names)} trùng lịch với ${f.where}` };
        }
        const codes = f.ids.map(id => userMap.get(id)?.code ?? id);
        return { index: f.index, message: `sinh viên ${listLabels(codes)} trùng lịch thi với ${f.where}` };
    });
};

// tìm lớp thi và kiểm tra quyền: admin, cán bộ coi thi (giảng viên / nhân viên) của lớp thi được điểm danh;
// giảng viên của lớp và giáo vụ (hậu kiểm) chỉ được xem. permissions:
// QR và khuôn mặt chỉ trong ngày thi; thủ công thì cán bộ coi thi chỉ trong ngày thi, admin bất kỳ lúc nào
const findAccessibleExamRoom = async (classId, examCode, user) => {
    if (!mongoose.isValidObjectId(classId)) return { status: 404, message: 'Không tìm thấy lớp học' };
    const [cls, exam] = await Promise.all([
        Classes.findById(classId),
        ExamClasses.findOne({ classId }).populate('rooms.roomId', 'code name')
    ]);
    if (!cls) return { status: 404, message: 'Không tìm thấy lớp học' };

    const room = exam?.rooms.find(r => r.examCode === examCode);
    if (!room) return { status: 404, message: 'Không tìm thấy lớp thi' };

    const isAdmin = user.role === 'admin';
    const isAcademicAffair = user.role === 'academic_affair';
    const isInvigilator = isInvigilatorRole(user) && room.invigilators.some(id => String(id) === String(user.userId));
    const isClassTeacher = user.role === 'teacher' && String(cls.teacherId) === String(user.userId);
    if (!isAdmin && !isAcademicAffair && !isInvigilator && !isClassTeacher) {
        return { status: 403, message: 'Bạn không có quyền truy cập lớp thi này' };
    }

    const canEdit = isAdmin || isInvigilator;
    const isExamDay = todayInVN() === examDateKey(room);
    const permissions = {
        edit: canEdit,
        manual: canEdit && (isAdmin || isExamDay),
        qr: canEdit && isExamDay,
        face: canEdit && isExamDay
    };
    return { cls, exam, room, canEdit, permissions };
};

module.exports = {
    examDateKey, isPastExam, roomCodeOf, getLockedExamCodes, hasUnlockedExamInRoom,
    findExamConflicts, findAccessibleExamRoom
};
