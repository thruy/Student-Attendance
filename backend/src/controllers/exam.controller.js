const User = require('../models/Users');
const Room = require('../models/Room');
const ExamClasses = require('../models/ExamClasses');
const { formatClassDetail, findAccessibleClass } = require('../utils/class');
const { getLockedExamCodes, getAttendanceStatuses, findExamConflicts, roomCodeOf } = require('../utils/exam');
const { INVIGILATOR_ROLES } = require('../utils/role');

const lockedMessage = (examCode, action) => `Lớp thi ${examCode} đã điểm danh hoặc đã thi, không thể ${action}`;
const staleMessage = 'Danh sách lớp thi đã được người khác cập nhật, vui lòng tải lại trang';

// phiên bản client gửi lên (updatedAt của bản đã tải, null = chưa có bản lưu) phải khớp bản đang lưu,
// tránh 2 người cùng chia một lớp mà người lưu sau ghi đè người lưu trước
const isSameVersion = (saved, updatedAt) => (saved
    ? !!updatedAt && saved.updatedAt.getTime() === new Date(updatedAt).getTime()
    : !updatedAt);

// kết quả chia lớp thi gửi về frontend, phòng/sinh viên/cán bộ coi thi chỉ gửi id; locked: lớp thi đã khóa;
// attendanceStatus: trạng thái điểm danh của lớp thi (utils/exam.js#attendanceStatusOf)
const formatExam = (exam, lockedCodes, statuses) => exam && ({
    updatedAt: exam.updatedAt,
    rooms: exam.rooms.map((r, i) => ({
        examCode: r.examCode,
        roomId: String(r.roomId),
        startTime: r.startTime,
        endTime: r.endTime,
        invigilators: r.invigilators.map(String),
        students: r.students.map(String),
        locked: lockedCodes.has(r.examCode),
        attendanceStatus: statuses[i]
    }))
});

// formatExam kèm trạng thái khóa và trạng thái điểm danh lấy từ DB
const loadExamResponse = async (classId, exam) => {
    if (!exam) return null;
    const [lockedCodes, statuses] = await Promise.all([
        getLockedExamCodes(classId, exam.rooms),
        getAttendanceStatuses(exam.rooms.map(room => ({ classId, room })))
    ]);
    return formatExam(exam, lockedCodes, statuses);
};

const sortedIds = (ids) => [...new Set(ids.map(String))].sort();
const sameIds = (a, b) => {
    const x = sortedIds(a);
    const y = sortedIds(b);
    return x.length === y.length && x.every((id, i) => id === y[i]);
};

// lớp thi đã khóa phải được gửi lại y nguyên
const isUnchanged = (saved, row) => String(saved.roomId) === String(row.roomId)
    && saved.startTime.getTime() === row.startTime.getTime()
    && saved.endTime.getTime() === row.endTime.getTime()
    && sameIds(saved.invigilators, row.invigilators)
    && sameIds(saved.students, row.students);

// thông tin lớp + kết quả chia lớp thi đã lưu + người có thể coi thi (giảng viên, nhân viên) + phòng thi để chọn
// roomOptions gồm phòng đang hoạt động và các phòng lớp thi đang dùng (kể cả đã tắt) để hiển thị
const getClassExam = async (req, res) => {
    try {
        const { classId } = req.params;
        const { cls, status, message } = await findAccessibleClass(classId, req.user, { populate: true });
        if (!cls) { return res.status(status).json({ message }); }

        const [exam, invigilatorOptions] = await Promise.all([
            ExamClasses.findOne({ classId }),
            User.find({ role: { $in: INVIGILATOR_ROLES } }).select('_id name code email role').sort({ role: -1, code: 1 }) // giảng viên trước, nhân viên sau
        ]);
        const [examResponse, roomOptions] = await Promise.all([
            loadExamResponse(classId, exam),
            Room.find({ $or: [{ active: true }, { _id: { $in: exam ? exam.rooms.map(r => r.roomId) : [] } }] })
                .select('_id code name capacity building active')
                .sort({ code: 1 })
        ]);
        res.status(200).json({
            class: formatClassDetail(cls),
            exam: examResponse,
            invigilatorOptions,
            roomOptions
        });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lấy thông tin lớp thi', error: err.message });
    }
};

// lưu (ghi đè) toàn bộ danh sách lớp thi của một lớp học (admin, giáo vụ)
const saveClassExam = async (req, res) => {
    try {
        const { classId } = req.params;
        const { cls, status, message } = await findAccessibleClass(classId, req.user);
        if (!cls) { return res.status(status).json({ message }); }

        const rows = req.body.rooms.map(r => ({
            examCode: r.examCode,
            roomId: r.roomId,
            startTime: new Date(r.startTime),
            endTime: new Date(r.endTime),
            invigilators: [...new Set(r.invigilators)],
            students: r.students
        }));

        const saved = await ExamClasses.findOne({ classId });
        if (!isSameVersion(saved, req.body.updatedAt)) {
            return res.status(409).json({ message: staleMessage });
        }

        // lớp thi đã khóa không được sửa hay xóa
        const savedRooms = saved?.rooms || [];
        const lockedCodes = await getLockedExamCodes(classId, savedRooms);
        for (const old of savedRooms.filter(r => lockedCodes.has(r.examCode))) {
            const row = rows.find(r => r.examCode === old.examCode);
            if (!row) { return res.status(409).json({ message: lockedMessage(old.examCode, 'xóa') }); }
            if (!isUnchanged(old, row)) { return res.status(409).json({ message: lockedMessage(old.examCode, 'sửa') }); }
        }

        // mỗi sinh viên phải thuộc lớp học, chỉ nằm trong một lớp thi và mọi sinh viên đều phải được xếp
        const classStudentIds = new Set(cls.students.map(String));
        const assigned = new Set();
        for (const r of rows) {
            for (const studentId of r.students) {
                if (!classStudentIds.has(studentId)) {
                    return res.status(400).json({ message: `Lớp thi ${r.examCode} có sinh viên không thuộc lớp học` });
                }
                if (assigned.has(studentId)) {
                    return res.status(400).json({ message: 'Có sinh viên được xếp vào nhiều lớp thi' });
                }
                assigned.add(studentId);
            }
        }
        if (assigned.size < classStudentIds.size) {
            return res.status(400).json({ message: `Còn ${classStudentIds.size - assigned.size} sinh viên chưa được xếp lớp thi` });
        }

        // phòng thi phải tồn tại; lớp thi chưa khóa thì phòng phải đang hoạt động và đủ sức chứa
        const roomDocs = await Room.find({ _id: { $in: [...new Set(rows.map(r => r.roomId))] } });
        const roomMap = new Map(roomDocs.map(room => [String(room._id), room]));
        const roomErrors = [];
        rows.forEach((r, i) => {
            const room = roomMap.get(String(r.roomId));
            const field = `rooms[${i}]`;
            if (!room) { roomErrors.push({ field, message: 'Phòng thi không tồn tại' }); return; }
            if (lockedCodes.has(r.examCode)) return;
            if (!room.active) roomErrors.push({ field, message: `Phòng ${room.code} đang không hoạt động` });
            if (r.students.length > room.capacity) {
                roomErrors.push({ field, message: `Số sinh viên (${r.students.length}) vượt quá sức chứa phòng ${room.code} (${room.capacity})` });
            }
        });
        if (roomErrors.length) {
            return res.status(400).json({ message: 'Thông tin phòng thi không hợp lệ', errors: roomErrors });
        }

        // cán bộ coi thi phải là giảng viên hoặc nhân viên
        const invigilatorIds = [...new Set(rows.flatMap(r => r.invigilators))];
        const invigilatorCount = await User.countDocuments({ _id: { $in: invigilatorIds }, role: { $in: INVIGILATOR_ROLES } });
        if (invigilatorCount !== invigilatorIds.length) {
            return res.status(400).json({ message: 'Cán bộ coi thi phải là giảng viên hoặc nhân viên trong hệ thống' });
        }

        // mã lớp thi duy nhất trên toàn hệ thống
        const codes = rows.map(r => r.examCode);
        const taken = await ExamClasses.findOne({ classId: { $ne: classId }, 'rooms.examCode': { $in: codes } }).select('rooms.examCode');
        if (taken) {
            const takenCodes = taken.rooms.map(r => r.examCode).filter(code => codes.includes(code));
            return res.status(409).json({ message: `Mã lớp thi ${takenCodes.join(', ')} đã được sử dụng` });
        }

        // trùng lịch phòng thi / cán bộ coi thi / sinh viên
        const conflicts = await findExamConflicts({ classId, rows, lockedCodes, roomMap });
        if (conflicts.length) {
            return res.status(409).json({
                message: 'Lịch thi bị trùng',
                errors: conflicts.map(c => ({ field: `rooms[${c.index}]`, message: c.message }))
            });
        }

        // so-và-ghi nguyên tử theo updatedAt đã kiểm tra ở trên: có người lưu xen vào giữa thì không khớp -> 409;
        // tạo mới mà người khác vừa tạo trước thì trùng classId (unique) -> 11000 -> 409
        const data = { classId, updatedBy: req.user.userId, rooms: rows };
        const exam = saved
            ? await ExamClasses.findOneAndUpdate(
                { classId, updatedAt: saved.updatedAt },
                data,
                { returnDocument: 'after', runValidators: true }
            )
            : await ExamClasses.create(data);
        if (!exam) {
            return res.status(409).json({ message: staleMessage });
        }

        res.status(200).json({
            message: 'Lưu danh sách lớp thi thành công',
            exam: await loadExamResponse(classId, exam)
        });
    } catch (err) {
        if (err.code === 11000) {
            const message = err.keyPattern?.classId ? staleMessage : 'Mã lớp thi đã được sử dụng';
            return res.status(409).json({ message });
        }
        res.status(500).json({ message: 'Lỗi khi lưu danh sách lớp thi', error: err.message });
    }
};

// xóa toàn bộ danh sách lớp thi, chỉ khi chưa có lớp thi nào bị khóa
const deleteClassExam = async (req, res) => {
    try {
        const { classId } = req.params;
        const { cls, status, message } = await findAccessibleClass(classId, req.user);
        if (!cls) { return res.status(status).json({ message }); }

        const exam = await ExamClasses.findOne({ classId });
        if (!exam) {
            return res.status(404).json({ message: 'Lớp học chưa được chia lớp thi' });
        }
        // ?updatedAt= của bản đã tải, tránh xóa mất bản người khác vừa lưu
        if (!isSameVersion(exam, req.query.updatedAt)) {
            return res.status(409).json({ message: staleMessage });
        }
        const lockedCodes = await getLockedExamCodes(classId, exam.rooms);
        if (exam.rooms.some(r => lockedCodes.has(r.examCode))) {
            return res.status(409).json({ message: 'Đã có lớp thi được điểm danh hoặc đã thi, không thể xóa danh sách lớp thi' });
        }

        const { deletedCount } = await ExamClasses.deleteOne({ classId, updatedAt: exam.updatedAt });
        if (!deletedCount) {
            return res.status(409).json({ message: staleMessage });
        }
        res.status(200).json({ message: 'Đã xóa danh sách lớp thi' });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi xóa danh sách lớp thi', error: err.message });
    }
};

// lịch thi của sinh viên đang đăng nhập
const getMyExams = async (req, res) => {
    try {
        const { userId } = req.user;
        const exams = await ExamClasses.find({ 'rooms.students': userId })
            .populate('classId', 'name subjectCode classCode semester')
            .populate('rooms.roomId', 'code name')
            .populate('rooms.invigilators', 'name email');

        const result = exams
            .map(exam => {
                const room = exam.rooms.find(r => r.students.some(id => String(id) === String(userId)));
                return {
                    classId: exam.classId?._id,
                    name: exam.classId?.name,
                    subjectCode: exam.classId?.subjectCode,
                    classCode: exam.classId?.classCode,
                    semester: exam.classId?.semester,
                    examCode: room.examCode,
                    room: roomCodeOf(room),
                    startTime: room.startTime,
                    endTime: room.endTime,
                    numberOfStudents: room.students.length,
                    invigilators: room.invigilators.map(t => ({ name: t.name, email: t.email }))
                };
            })
            .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

        res.status(200).json({ exams: result });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lấy lịch thi', error: err.message });
    }
};

// các lớp thi mà cán bộ coi thi (giảng viên / nhân viên) đang đăng nhập được phân công
const getMyInvigilations = async (req, res) => {
    try {
        const { userId } = req.user;
        const exams = await ExamClasses.find({ 'rooms.invigilators': userId })
            .populate('classId', 'name subjectCode classCode semester')
            .populate('rooms.roomId', 'code name');

        const items = exams.flatMap(exam => exam.rooms
            .filter(r => r.invigilators.some(id => String(id) === String(userId)))
            .map(room => ({ exam, classId: exam.classId?._id, room })));
        const statuses = await getAttendanceStatuses(items);

        const result = items
            .map(({ exam, classId, room }, i) => ({
                classId,
                name: exam.classId?.name,
                subjectCode: exam.classId?.subjectCode,
                classCode: exam.classId?.classCode,
                semester: exam.classId?.semester,
                examCode: room.examCode,
                room: roomCodeOf(room),
                startTime: room.startTime,
                endTime: room.endTime,
                numberOfStudents: room.students.length,
                attendanceStatus: statuses[i]
            }))
            .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

        res.status(200).json({ exams: result });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lấy lịch coi thi', error: err.message });
    }
};

module.exports = { getClassExam, saveClassExam, deleteClassExam, getMyExams, getMyInvigilations };
