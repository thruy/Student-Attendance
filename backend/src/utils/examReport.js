const User = require('../models/Users');
const Classes = require('../models/Classes');
const ExamClasses = require('../models/ExamClasses');
const Attendances = require('../models/Attendances');
const { attendanceStatusOf, examDateKey, roomCodeOf } = require('./exam');

// ngưỡng cảnh báo hậu kiểm (cố định)
const REPORT_RULES = {
    // điểm danh QR / khuôn mặt sớm hơn giờ bắt đầu thi quá số phút này, hoặc sau giờ kết thúc
    earlyMinutes: 30,
    // khoảng cách cosine của lần điểm danh khuôn mặt lớn hơn mức này (ngưỡng nhận diện 0.30) thì cần xem lại
    faceNearThreshold: 0.25,
    // tỷ lệ vắng của lớp thi đã chốt vượt mức này
    highAbsentRate: 0.2
};

// mức độ cảnh báo: danger (cần xử lý) | warning (nên xem lại) | info (để biết)
const LEVEL_ORDER = { danger: 0, warning: 1, info: 2 };

const formatDateTimeVN = (date) => new Date(date).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
});

// kết quả của một sinh viên trong lớp thi (đã tính cả tự chốt chưa ghi vào dữ liệu):
// present | absent (bị đánh vắng) | not_taken (không được điểm danh, ghi vắng khi chốt) | pending (chưa điểm danh, chưa chốt)
const studentResult = (record, finalized) => {
    if (record?.status === 'yes') return 'present';
    if (record?.status === 'no') return record.method ? 'absent' : 'not_taken';
    return finalized ? 'not_taken' : 'pending';
};

// báo cáo hậu kiểm điểm danh thi của một học kỳ (lớp học có semester tương ứng), chỉ đọc:
// không ghi gì vào DB, trạng thái tự chốt khi hết ngày thi được tính lúc đọc (utils/exam.js#isFinalized)
const buildExamAttendanceReport = async (semester) => {
    const classes = await Classes.find({ semester }).select('_id subjectCode name classCode').lean();
    const classMap = new Map(classes.map(c => [String(c._id), c]));
    const classIds = classes.map(c => c._id);

    const [exams, attendances] = await Promise.all([
        ExamClasses.find({ classId: { $in: classIds } }).populate('rooms.roomId', 'code').lean(),
        Attendances.find({ classId: { $in: classIds }, examCode: { $type: 'string' } }).select('-qrToken').lean()
    ]);
    const attendanceMap = new Map(attendances.map(a => [`${a.classId}:${a.examCode}`, a]));

    const userIds = new Set();
    exams.forEach(exam => exam.rooms.forEach(room => {
        room.students.forEach(id => userIds.add(String(id)));
        room.invigilators.forEach(id => userIds.add(String(id)));
    }));
    attendances.forEach(a => {
        [a.teacherId, a.finalizedBy, ...(a.finalizeHistory || []).map(h => h.by)].filter(Boolean).forEach(id => userIds.add(String(id)));
    });
    const users = await User.find({ _id: { $in: [...userIds] } }).select('name code role').lean();
    const userMap = new Map(users.map(u => [String(u._id), u]));
    const userOf = (id) => (id ? userMap.get(String(id)) : null);
    const nameOf = (id) => userOf(id)?.name ?? 'Không rõ';

    const rooms = [];
    const absentStudents = [];
    const warnings = [];

    for (const exam of exams) {
        const cls = classMap.get(String(exam.classId));
        for (const room of exam.rooms) {
            const attendance = attendanceMap.get(`${exam.classId}:${room.examCode}`);
            const status = attendanceStatusOf(room, attendance);
            const finalized = status === 'finalized';
            const base = {
                classId: cls._id,
                subjectCode: cls.subjectCode,
                subjectName: cls.name,
                classCode: cls.classCode,
                examCode: room.examCode,
                room: roomCodeOf(room),
                startTime: room.startTime,
                endTime: room.endTime,
                date: examDateKey(room)
            };
            const warn = (level, type, message, student) => warnings.push({
                ...base, level, type, message,
                student: student ? { id: student._id, code: student.code, name: student.name } : null
            });

            // sinh viên lấy theo danh sách lớp thi; record lấy từ phiên điểm danh (nếu có)
            const recordMap = new Map((attendance?.records || []).map(r => [String(r.studentId), r]));
            const counts = { present: 0, absent: 0, notTaken: 0, pending: 0 };
            const earliest = new Date(room.startTime).getTime() - REPORT_RULES.earlyMinutes * 60 * 1000;
            const latest = new Date(room.endTime).getTime();

            for (const studentId of room.students) {
                const student = userOf(studentId) || { _id: studentId, code: '', name: 'Không rõ' };
                const record = recordMap.get(String(studentId));
                const result = studentResult(record, finalized);
                if (result === 'present') counts.present++;
                else if (result === 'absent') counts.absent++;
                else if (result === 'not_taken') counts.notTaken++;
                else counts.pending++;

                if (result === 'absent' || result === 'not_taken') {
                    absentStudents.push({
                        ...base,
                        student: { id: student._id, code: student.code, name: student.name },
                        reason: result
                    });
                }

                // bằng chứng điểm danh tự động bất thường
                if (record?.status === 'yes' && (record.method === 'qr' || record.method === 'face') && record.checkInTime) {
                    const time = new Date(record.checkInTime).getTime();
                    if (time < earliest || time > latest) {
                        const method = record.method === 'qr' ? 'QR' : 'khuôn mặt';
                        warn('warning', 'OUT_OF_TIME', `Điểm danh ${method} lúc ${formatDateTimeVN(record.checkInTime)}, ngoài giờ thi`, student);
                    }
                }
                if (record?.status === 'yes' && record.method === 'face' && record.distance > REPORT_RULES.faceNearThreshold) {
                    warn('warning', 'FACE_NEAR_THRESHOLD', `Điểm danh khuôn mặt với độ lệch ${record.distance} (sát ngưỡng nhận diện), nên đối chiếu lại`, student);
                }
            }

            const total = room.students.length;
            const absentTotal = counts.absent + counts.notTaken;

            // cảnh báo theo lớp thi
            if (status === 'reopened') {
                warn('danger', 'REOPENED', `Đã mở chốt lúc ${formatDateTimeVN(attendance.reopenedAt)} nhưng chưa chốt lại`);
            }
            (attendance?.finalizeHistory || [])
                .filter(h => h.action === 'unfinalize')
                .forEach(h => warn('info', 'UNFINALIZED', `${nameOf(h.by)} mở chốt lúc ${formatDateTimeVN(h.at)}, lý do: ${h.reason || '(không có)'}`));

            const noneTaken = total > 0 && counts.present === 0 && counts.absent === 0;
            if (finalized && noneTaken) {
                warn('danger', 'NO_ATTENDANCE', 'Không có sinh viên nào được điểm danh, toàn bộ bị ghi vắng khi chốt');
            } else if (finalized && counts.notTaken > 0) {
                warn('warning', 'NOT_TAKEN', `${counts.notTaken} sinh viên không được điểm danh, bị ghi vắng khi chốt`);
            }
            if (finalized && !noneTaken && total > 0 && absentTotal / total > REPORT_RULES.highAbsentRate) {
                warn('warning', 'HIGH_ABSENT', `Tỷ lệ vắng ${Math.round(absentTotal / total * 100)}% (${absentTotal}/${total})`);
            }
            // location là vị trí của phiên QR gần nhất; không có thì sinh viên quét ở đâu cũng điểm danh được
            if (attendance?.records?.some(r => r.method === 'qr') && attendance.location?.lat == null) {
                warn('info', 'QR_NO_LOCATION', 'Phiên điểm danh QR không kiểm tra vị trí sinh viên');
            }
            if (attendance?.teacherId && !room.invigilators.some(id => String(id) === String(attendance.teacherId))) {
                const by = userOf(attendance.teacherId);
                const role = by?.role === 'admin' ? ' (admin)' : '';
                warn('info', 'NOT_INVIGILATOR', `Người điểm danh gần nhất là ${by?.name ?? 'Không rõ'}${role}, không phải cán bộ coi thi`);
            }

            rooms.push({
                ...base,
                invigilators: room.invigilators.map(nameOf),
                status,
                total,
                ...counts,
                finalizedAt: finalized ? attendance?.finalizedAt ?? null : null,
                // null + finalizedAt = hệ thống tự chốt; đã qua ngày thi mà chưa có phiên thì finalizedAt cũng null
                finalizedBy: finalized && attendance?.finalizedBy ? nameOf(attendance.finalizedBy) : null
            });
        }
    }

    const byExam = (a, b) => new Date(a.startTime) - new Date(b.startTime) || a.examCode.localeCompare(b.examCode);
    rooms.sort(byExam);
    absentStudents.sort(byExam);
    warnings.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || byExam(a, b));

    const warningCount = new Map();
    warnings.forEach(w => warningCount.set(`${w.classId}:${w.examCode}`, (warningCount.get(`${w.classId}:${w.examCode}`) || 0) + 1));
    rooms.forEach(r => { r.warningCount = warningCount.get(`${r.classId}:${r.examCode}`) || 0; });

    const sum = (key) => rooms.reduce((acc, r) => acc + r[key], 0);
    const countStatus = (status) => rooms.filter(r => r.status === status).length;
    const countLevel = (level) => warnings.filter(w => w.level === level).length;

    return {
        semester,
        rules: REPORT_RULES,
        summary: {
            examCount: rooms.length,
            finalized: countStatus('finalized'),
            reopened: countStatus('reopened'),
            open: countStatus('open'),
            none: countStatus('none'),
            students: sum('total'),
            present: sum('present'),
            absent: sum('absent'),
            notTaken: sum('notTaken'),
            pending: sum('pending'),
            warnings: { danger: countLevel('danger'), warning: countLevel('warning'), info: countLevel('info') }
        },
        rooms,
        absentStudents,
        warnings
    };
};

module.exports = { REPORT_RULES, buildExamAttendanceReport };
