const mongoose = require('mongoose');
const User = require('../models/Users');
const Attendances = require('../models/Attendances');
const { findAccessibleExamRoom, examDateKey, examDayEnd, notFinalizedFilter, roomCodeOf } = require('../utils/exam');
const {
    parseLocation, activeQrFilter, isQrActive, formatQrSession, parseQrMinutes, applyQrSession, mergeManualRecords,
    canSeeQrToken, withoutQrToken
} = require('../utils/attendance');
const { requestEmbedding, findBestMatch, faceMatches, isComparable } = require('../utils/face');
const { sendFaceError } = require('./face.controller');

const NO_PERMISSION = 'Chỉ cán bộ coi thi của lớp thi và admin mới được điểm danh';
const NOT_EXAM_DAY = 'Chỉ được điểm danh trong ngày thi';
const FINALIZED = 'Điểm danh lớp thi đã được chốt, không thể thay đổi';
const MAX_REASON_LENGTH = 500;

const formatUser = (u) => ({ id: u._id, name: u.name, email: u.email, code: u.code });

// lấy phiên điểm danh của lớp thi, chưa có thì tạo (danh sách lấy từ lớp thi, chưa điểm danh)
// upsert nguyên tử; 2 request cùng tạo có thể đụng unique index, khi đó đọc lại document đã có
// teacherId bỏ trống khi hệ thống tự chốt lớp thi chưa ai điểm danh
const findOrCreateRoomAttendance = async ({ classId, examCode, room, teacherId, type }) => {
    const filter = { classId, examCode };
    try {
        return await Attendances.findOneAndUpdate(
            filter,
            {
                // classId, examCode lấy từ filter khi tạo mới
                $setOnInsert: {
                    ...(teacherId ? { teacherId } : {}),
                    type,
                    date: examDateKey(room),
                    records: room.students.map(studentId => ({ studentId, status: null }))
                }
            },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
    } catch (err) {
        if (err.code === 11000) return Attendances.findOne(filter);
        throw err;
    }
};

// chốt điểm danh: sinh viên chưa điểm danh thành vắng, kết thúc phiên QR đang mở, ghi lịch sử
// userId = null: hệ thống tự chốt, at = lúc hết ngày thi (không tự chốt đè lên lần admin mở chốt sau ngày thi)
// trả về phiên đã chốt, null nếu đã được chốt trước đó
const finalizeRoomAttendance = async ({ classId, examCode, room, userId, at }) => {
    const attendance = await findOrCreateRoomAttendance({ classId, examCode, room, teacherId: userId, type: 'manual' });
    const now = new Date();
    const set = { finalizedAt: at, finalizedBy: userId, reopenedAt: null, 'records.$[pending].status': 'no' };
    if (isQrActive(attendance, now)) set.endedAt = now;

    const filter = { _id: attendance._id, finalizedAt: null };
    if (!userId) filter.$or = [{ reopenedAt: null }, { reopenedAt: { $lt: examDayEnd(room) } }];
    return Attendances.findOneAndUpdate(
        filter,
        { $set: set, $push: { finalizeHistory: { action: 'finalize', by: userId, at } } },
        { arrayFilters: [{ 'pending.status': null }], returnDocument: 'after' }
    );
};

// hết ngày thi mà chưa chốt (và admin chưa mở chốt) thì coi là đã chốt; lần đầu có người mở xem
// thì ghi hẳn việc tự chốt vào dữ liệu (vắng, lịch sử) để dữ liệu lưu khớp với trạng thái hiển thị
const materializeAutoFinalize = async ({ classId, examCode, room, attendance, finalized }) => {
    if (!finalized || attendance?.finalizedAt) return attendance;
    return await finalizeRoomAttendance({ classId, examCode, room, userId: null, at: examDayEnd(room) })
        ?? Attendances.findOne({ classId, examCode });
};

// trạng thái chốt + lịch sử chốt / mở chốt kèm tên người thực hiện (by = null: hệ thống tự chốt)
const formatFinalization = async (attendance, finalized) => {
    const history = attendance?.finalizeHistory || [];
    const ids = [attendance?.finalizedBy, ...history.map(h => h.by)].filter(Boolean);
    const users = ids.length ? await User.find({ _id: { $in: ids } }).select('name role') : [];
    const userMap = new Map(users.map(u => [String(u._id), { id: u._id, name: u.name, role: u.role }]));
    const userOf = (id) => (id ? userMap.get(String(id)) ?? null : null);
    return {
        finalized,
        finalizedAt: attendance?.finalizedAt ?? null,
        finalizedBy: userOf(attendance?.finalizedBy),
        reopenedAt: attendance?.reopenedAt ?? null,
        history: history.map(h => ({ action: h.action, at: h.at, reason: h.reason ?? null, by: userOf(h.by) }))
    };
};

// thông tin lớp thi + danh sách sinh viên + phiên điểm danh + trạng thái chốt + quyền của người dùng
// (admin, giảng viên, nhân viên, giáo vụ chỉ xem); giáo vụ không nhận mã QR: attendance bỏ qrToken, qrSession = null
const getRoomAttendance = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const access = await findAccessibleExamRoom(classId, examCode, req.user);
        const { cls, room, finalized, permissions, status, message } = access;
        if (!room) { return res.status(status).json({ message }); }

        const [students, invigilators, attendance, faceRegisteredCount] = await Promise.all([
            User.find({ _id: { $in: room.students } }).select('_id name email code'),
            User.find({ _id: { $in: room.invigilators } }).select('_id name email code'),
            materializeAutoFinalize({ classId, examCode, room, attendance: access.attendance, finalized }),
            User.countDocuments({ _id: { $in: room.students }, 'faceData.embedding.0': { $exists: true } })
        ]);

        const showQr = canSeeQrToken(req.user);
        res.status(200).json({
            class: {
                classId: cls._id,
                subjectCode: cls.subjectCode,
                name: cls.name,
                classCode: cls.classCode,
                semester: cls.semester
            },
            room: {
                examCode: room.examCode,
                room: roomCodeOf(room),
                startTime: room.startTime,
                endTime: room.endTime,
                date: examDateKey(room),
                invigilators: invigilators.map(formatUser)
            },
            students: students.map(formatUser),
            attendance: showQr ? attendance : withoutQrToken(attendance),
            qrSession: showQr && attendance && isQrActive(attendance) ? formatQrSession(attendance, room.students.length) : null,
            finalization: await formatFinalization(attendance, finalized),
            faceRegisteredCount,
            permissions
        });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lấy thông tin điểm danh lớp thi', error: err.message });
    }
};

// điểm danh thủ công cho lớp thi
const saveRoomAttendance = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const { records } = req.body;
        const { room, canEdit, finalized, permissions, status, message } = await findAccessibleExamRoom(classId, examCode, req.user);
        if (!room) { return res.status(status).json({ message }); }
        if (!canEdit) { return res.status(403).json({ message: NO_PERMISSION }); }
        if (finalized) { return res.status(409).json({ message: FINALIZED }); }
        if (!permissions.manual) { return res.status(403).json({ message: NOT_EXAM_DAY }); }

        if (!Array.isArray(records)) { return res.status(400).json({ message: 'Thiếu dữ liệu điểm danh' }); }
        const roomStudentIds = new Set(room.students.map(String));
        if (records.some(r => !roomStudentIds.has(String(r?.studentId)))) {
            return res.status(400).json({ message: 'Có sinh viên không thuộc lớp thi' });
        }
        if (records.some(r => !['yes', 'no', null].includes(r.status))) {
            return res.status(400).json({ message: 'Trạng thái điểm danh không hợp lệ' });
        }

        const teacherId = req.user.userId;
        const attendance = await findOrCreateRoomAttendance({ classId, examCode, room, teacherId, type: 'manual' });
        // chỉ ghi khi phiên vẫn chưa bị chốt (lệnh chốt có thể chen vào sau khi kiểm tra ở trên)
        const result = await Attendances.updateOne(
            { _id: attendance._id, ...notFinalizedFilter(room) },
            { $set: { records: mergeManualRecords(attendance.records, records), teacherId } }
        );
        if (result.matchedCount === 0) { return res.status(409).json({ message: FINALIZED }); }

        res.status(200).json({ message: 'Lưu điểm danh thành công', attendance: await Attendances.findById(attendance._id) });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lưu điểm danh lớp thi', error: err.message });
    }
};

const startRoomQrSession = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const { lat, lng, accuracy, duration } = req.body;
        const teacherId = req.user.userId;
        const { room, canEdit, finalized, permissions, status, message } = await findAccessibleExamRoom(classId, examCode, req.user);
        if (!room) { return res.status(status).json({ message }); }
        if (!canEdit) { return res.status(403).json({ message: NO_PERMISSION }); }
        if (finalized) { return res.status(409).json({ message: FINALIZED }); }
        if (!permissions.qr) { return res.status(403).json({ message: NOT_EXAM_DAY }); }

        const location = parseLocation(lat, lng, accuracy);
        if ((lat != null || lng != null) && !location) { return res.status(400).json({ message: 'Tọa độ không hợp lệ' }); }

        const minutes = parseQrMinutes(duration);
        if (!minutes) { return res.status(400).json({ message: 'Thời gian hiệu lực phải từ 1 đến 180 phút' }); }

        const now = new Date();
        const attendance = await findOrCreateRoomAttendance({ classId, examCode, room, teacherId, type: 'qr' });
        if (isQrActive(attendance, now)) {
            return res.status(200).json({ message: 'Phiên điểm danh QR đang diễn ra', session: formatQrSession(attendance, room.students.length) });
        }

        // phiên bị chốt ngay sau bước kiểm tra thì sinh viên vẫn không điểm danh được (filter finalizedAt khi check-in)
        applyQrSession(attendance, room.students, { teacherId, minutes, location, now });
        await attendance.save();

        res.status(201).json({ message: 'Đã tạo phiên điểm danh QR', session: formatQrSession(attendance, room.students.length) });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi tạo phiên điểm danh', error: err.message });
    }
};

const endRoomQrSession = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const { room, canEdit, status, message } = await findAccessibleExamRoom(classId, examCode, req.user);
        if (!room) { return res.status(status).json({ message }); }
        if (!canEdit) { return res.status(403).json({ message: NO_PERMISSION }); }

        const active = await Attendances.findOne({ classId, examCode, ...activeQrFilter() });
        if (!active) { return res.status(404).json({ message: 'Không có phiên điểm danh QR nào đang diễn ra' }); }

        active.endedAt = new Date();
        await active.save();
        res.status(200).json({ message: 'Đã kết thúc phiên điểm danh QR' });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi kết thúc phiên điểm danh', error: err.message });
    }
};

// điểm danh bằng khuôn mặt: camera của cán bộ coi thi gửi 1 khung hình, so với ảnh đăng ký của sinh viên trong lớp thi
// không khớp vẫn trả 200 (matched: false) để camera tiếp tục chụp; ảnh chụp không được lưu lại
const faceCheckIn = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const teacherId = req.user.userId;
        const { room, canEdit, finalized, permissions, status, message } = await findAccessibleExamRoom(classId, examCode, req.user);
        if (!room) { return res.status(status).json({ message }); }
        if (!canEdit) { return res.status(403).json({ message: NO_PERMISSION }); }
        if (finalized) { return res.status(409).json({ message: FINALIZED }); }
        if (!permissions.face) { return res.status(403).json({ message: NOT_EXAM_DAY }); }

        const result = await requestEmbedding(req.file.buffer, { antiSpoofing: true });

        const students = await User.find({ _id: { $in: room.students } }).select('+faceData name code');
        const candidates = students
            .filter(s => isComparable(s.faceData, result))
            .map(s => ({ user: s, embedding: s.faceData.embedding }));
        const match = findBestMatch(result.embedding, candidates);
        const distance = Number.isFinite(match.distance) ? Number(match.distance.toFixed(4)) : null;
        if (!faceMatches(match)) {
            return res.status(200).json({ matched: false, distance, message: 'Không nhận diện được sinh viên thuộc lớp thi' });
        }

        const student = match.best.user;
        const studentId = new mongoose.Types.ObjectId(String(student._id));
        const attendance = await findOrCreateRoomAttendance({ classId, examCode, room, teacherId, type: 'face' });
        const open = notFinalizedFilter(room);

        // sinh viên chưa có trong danh sách điểm danh (phòng hợp lệ nhưng phiên tạo trước đó thiếu)
        if (!attendance.records.some(r => String(r.studentId) === String(studentId))) {
            await Attendances.updateOne(
                { _id: attendance._id, ...open, 'records.studentId': { $ne: studentId } },
                { $push: { records: { studentId, status: null } } }
            );
        }

        // cập nhật nguyên tử, giống điểm danh QR; phiên vừa bị chốt thì không ghi
        const now = new Date();
        const updated = await Attendances.updateOne(
            { _id: attendance._id, ...open, records: { $elemMatch: { studentId, status: { $ne: 'yes' } } } },
            {
                $set: {
                    teacherId,
                    'records.$.status': 'yes',
                    'records.$.method': 'face',
                    'records.$.checkInTime': now,
                    'records.$.distance': distance
                }
            }
        );
        if (updated.matchedCount === 0 && !await Attendances.exists({ _id: attendance._id, ...open })) {
            return res.status(409).json({ message: FINALIZED });
        }

        res.status(200).json({
            matched: true,
            alreadyCheckedIn: updated.modifiedCount === 0,
            student: { id: student._id, name: student.name, code: student.code },
            distance,
            message: updated.modifiedCount === 0
                ? `${student.name} đã được điểm danh trước đó`
                : `Điểm danh thành công: ${student.name}`
        });
    } catch (err) {
        sendFaceError(res, err, 'Lỗi khi điểm danh bằng khuôn mặt');
    }
};

// chốt điểm danh lớp thi (cán bộ coi thi của lớp thi trong ngày thi, admin từ ngày thi trở đi)
const finalizeAttendance = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const { room, canEdit, finalized, permissions, status, message } = await findAccessibleExamRoom(classId, examCode, req.user);
        if (!room) { return res.status(status).json({ message }); }
        if (!canEdit) { return res.status(403).json({ message: 'Chỉ cán bộ coi thi của lớp thi và admin mới được chốt điểm danh' }); }
        if (finalized) { return res.status(409).json({ message: 'Điểm danh lớp thi đã được chốt' }); }
        if (!permissions.finalize) { return res.status(403).json({ message: 'Chỉ được chốt điểm danh trong ngày thi' }); }

        const attendance = await finalizeRoomAttendance({ classId, examCode, room, userId: req.user.userId, at: new Date() });
        if (!attendance) { return res.status(409).json({ message: 'Điểm danh lớp thi đã được chốt' }); }
        res.status(200).json({ message: 'Đã chốt điểm danh lớp thi' });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi chốt điểm danh lớp thi', error: err.message });
    }
};

// mở chốt điểm danh lớp thi (chỉ admin, bắt buộc lý do); kết quả điểm danh giữ nguyên, sửa xong cần chốt lại
// mở trong ngày thi thì hết ngày vẫn tự chốt; mở sau ngày thi thì giữ trạng thái mở cho tới khi admin chốt lại
const unfinalizeAttendance = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
        if (!reason) { return res.status(400).json({ message: 'Vui lòng nhập lý do mở chốt' }); }
        if (reason.length > MAX_REASON_LENGTH) {
            return res.status(400).json({ message: `Lý do mở chốt tối đa ${MAX_REASON_LENGTH} ký tự` });
        }

        const access = await findAccessibleExamRoom(classId, examCode, req.user);
        const { room, finalized, permissions, status, message } = access;
        if (!room) { return res.status(status).json({ message }); }
        if (!finalized) { return res.status(409).json({ message: 'Điểm danh lớp thi chưa được chốt' }); }
        if (!permissions.unfinalize) { return res.status(403).json({ message: 'Chỉ admin mới được mở chốt điểm danh' }); }

        // tự chốt chưa được ghi vào dữ liệu thì ghi trước, để lịch sử có đủ lần chốt trước lần mở
        await materializeAutoFinalize({ classId, examCode, room, attendance: access.attendance, finalized });

        const now = new Date();
        const updated = await Attendances.findOneAndUpdate(
            { classId, examCode, finalizedAt: { $ne: null } },
            {
                $set: { finalizedAt: null, finalizedBy: null, reopenedAt: now },
                $push: { finalizeHistory: { action: 'unfinalize', by: req.user.userId, at: now, reason } }
            },
            { returnDocument: 'after' }
        );
        if (!updated) { return res.status(409).json({ message: 'Điểm danh lớp thi chưa được chốt' }); }
        res.status(200).json({ message: 'Đã mở chốt điểm danh lớp thi' });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi mở chốt điểm danh lớp thi', error: err.message });
    }
};

// xóa phiên điểm danh của lớp thi (chỉ admin, giống xóa phiên điểm danh buổi học)
// xóa hết phiên điểm danh thi của lớp thì danh sách lớp thi được mở khóa
// phiên đã chốt hoặc từng được chốt (có lịch sử) thì không xóa được, để giữ dữ liệu hậu kiểm
const deleteRoomAttendance = async (req, res) => {
    try {
        const { classId, examCode } = req.params;
        const { room, attendance, finalized, status, message } = await findAccessibleExamRoom(classId, examCode, req.user);
        if (!room) { return res.status(status).json({ message }); }
        if (!attendance) { return res.status(404).json({ message: 'Không tìm thấy phiên điểm danh' }); }

        const NOT_DELETABLE = 'Điểm danh lớp thi đã được chốt hoặc từng được chốt, không thể xóa';
        if (finalized || attendance.finalizeHistory?.length) { return res.status(409).json({ message: NOT_DELETABLE }); }

        const result = await Attendances.deleteOne({ _id: attendance._id, ...notFinalizedFilter(room), 'finalizeHistory.0': { $exists: false } });
        if (result.deletedCount === 0) { return res.status(409).json({ message: NOT_DELETABLE }); }
        res.status(200).json({ message: 'Đã xóa phiên điểm danh lớp thi thành công' });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi xóa phiên điểm danh lớp thi', error: err.message });
    }
};

module.exports = {
    getRoomAttendance, saveRoomAttendance, startRoomQrSession, endRoomQrSession, faceCheckIn,
    finalizeAttendance, unfinalizeAttendance, deleteRoomAttendance
};
