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

const DAY_MS = 24 * 60 * 60 * 1000;

// thời điểm hết ngày thi (0h ngày hôm sau, giờ VN): lúc hệ thống tự chốt điểm danh
const examDayEnd = (room) => new Date(new Date(`${examDateKey(room)}T00:00:00+07:00`).getTime() + DAY_MS);

// admin mở chốt sau khi hết ngày thi thì không tự chốt lại (mở chốt trong ngày thi vẫn tự chốt khi hết ngày)
const isReopenedAfterExamDay = (room, attendance) => !!attendance?.reopenedAt && attendance.reopenedAt >= examDayEnd(room);

// điểm danh lớp thi đã chốt: đã bấm chốt, hoặc đã hết ngày thi mà admin chưa mở chốt (tự chốt, kể cả chưa có phiên)
const isFinalized = (room, attendance) => !!attendance?.finalizedAt
    || (isPastExam(room) && !isReopenedAfterExamDay(room, attendance));

// điều kiện thêm vào filter của mọi lệnh ghi điểm danh lớp thi, để lệnh chốt chen vào giữa lúc đọc và ghi không bị ghi đè
const notFinalizedFilter = (room) => ({
    finalizedAt: null,
    ...(isPastExam(room) ? { reopenedAt: { $gte: examDayEnd(room) } } : {})
});

// trạng thái điểm danh hiển thị trong danh sách lớp thi:
// none (chưa có phiên) | open (đang điểm danh) | reopened (admin đã mở chốt) | finalized (đã chốt, kể cả tự chốt)
const attendanceStatusOf = (room, attendance) => {
    if (isFinalized(room, attendance)) return 'finalized';
    if (!attendance) return 'none';
    return attendance.reopenedAt ? 'reopened' : 'open';
};

// trạng thái điểm danh của nhiều lớp thi, items: [{ classId, room }], trả về theo đúng thứ tự items
const getAttendanceStatuses = async (items) => {
    if (items.length === 0) return [];
    const key = (classId, examCode) => `${classId}:${examCode}`;
    const attendances = await Attendances.find({ $or: items.map(({ classId, room }) => ({ classId, examCode: room.examCode })) })
        .select('classId examCode finalizedAt reopenedAt');
    const byKey = new Map(attendances.map(a => [key(a.classId, a.examCode), a]));
    return items.map(({ classId, room }) => attendanceStatusOf(room, byKey.get(key(classId, room.examCode))));
};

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
// QR và khuôn mặt chỉ trong ngày thi; thủ công thì cán bộ coi thi chỉ trong ngày thi, admin bất kỳ lúc nào;
// đã chốt thì không ai điểm danh được. Chốt: cán bộ coi thi / admin từ ngày thi (sau ngày thi chỉ admin, khi đã mở chốt);
// mở chốt: chỉ admin. attendance = phiên điểm danh của lớp thi (null nếu chưa có), finalized = isFinalized
const findAccessibleExamRoom = async (classId, examCode, user) => {
    if (!mongoose.isValidObjectId(classId)) return { status: 404, message: 'Không tìm thấy lớp học' };
    const [cls, exam, attendance] = await Promise.all([
        Classes.findById(classId),
        ExamClasses.findOne({ classId }).populate('rooms.roomId', 'code name'),
        Attendances.findOne({ classId, examCode: String(examCode) })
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
    const today = todayInVN();
    const examDate = examDateKey(room);
    const isExamDay = today === examDate;
    const finalized = isFinalized(room, attendance);
    const permissions = {
        edit: canEdit,
        manual: canEdit && (isAdmin || isExamDay) && !finalized,
        qr: canEdit && isExamDay && !finalized,
        face: canEdit && isExamDay && !finalized,
        finalize: canEdit && !finalized && today >= examDate && (isAdmin || isExamDay),
        unfinalize: isAdmin && finalized
    };
    return { cls, exam, room, attendance, finalized, canEdit, permissions };
};

module.exports = {
    examDateKey, isPastExam, examDayEnd, isFinalized, notFinalizedFilter, attendanceStatusOf, getAttendanceStatuses,
    roomCodeOf, getLockedExamCodes, hasUnlockedExamInRoom, findExamConflicts, findAccessibleExamRoom
};
