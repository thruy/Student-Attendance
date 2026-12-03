const mongoose = require('mongoose');
const Classes = require('../models/Classes');
const User = require('../models/Users');
const { isManager } = require('./role');

// thông tin lớp gửi về frontend, cls cần populate teacherId và students
// students: danh sách sinh viên đã populate để gửi (mặc định cả lớp, chi tiết lớp có phân trang thì chỉ một trang)
// studentCount: sĩ số cả lớp, không phụ thuộc phân trang
const formatClassDetail = (cls, students = cls.students) => ({
    classId: cls._id,
    subjectCode: cls.subjectCode,
    name: cls.name,
    classCode: cls.classCode,
    type: cls.type,
    semester: cls.semester,
    teacher: {
        id: cls.teacherId?._id,
        name: cls.teacherId?.name,
        email: cls.teacherId?.email,
        code: cls.teacherId?.code
    },
    schedule: cls.schedule.map(s => ({
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room
    })),
    date: cls.date.map(d => d.toISOString().split('T')[0]),
    studentCount: cls.students.length,
    students: students.map(student => ({
        id: student._id,
        name: student.name,
        email: student.email,
        code: student.code
    }))
});

// chi tiết lớp (cls chưa populate) kèm danh sách sinh viên, giữ thứ tự sinh viên trong lớp
// có ?limit thì chỉ lấy sinh viên của trang ?page và trả pagination; không có thì trả cả lớp, pagination = null
const loadClassDetail = async (cls, query = {}) => {
    await cls.populate('teacherId', 'name email code');
    const limit = parseInt(query.limit);
    if (!(limit > 0)) {
        await cls.populate('students', 'name email code');
        return { class: formatClassDetail(cls), pagination: null };
    }

    const page = Math.max(parseInt(query.page) || 1, 1);
    const total = cls.students.length;
    const ids = cls.students.slice((page - 1) * limit, page * limit);
    const users = await User.find({ _id: { $in: ids } }).select('name email code');
    const userMap = new Map(users.map(u => [String(u._id), u]));
    const students = ids.map(id => userMap.get(String(id))).filter(Boolean);
    return {
        class: formatClassDetail(cls, students),
        pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
    };
};

const idOf = (ref) => String(ref?._id ?? ref);

// admin, giáo vụ: mọi lớp; giảng viên: lớp mình phụ trách; sinh viên: lớp mình học
const canAccessClass = (cls, user) => {
    if (isManager(user)) return true;
    if (user.role === 'teacher') return idOf(cls.teacherId) === String(user.userId);
    return cls.students.some(s => idOf(s) === String(user.userId));
};

// tìm lớp và kiểm tra quyền truy cập; populate = true để lấy kèm thông tin giảng viên/sinh viên
const findAccessibleClass = async (classId, user, { populate = false } = {}) => {
    if (!mongoose.isValidObjectId(classId)) return { status: 404, message: 'Không tìm thấy lớp học' };
    let query = Classes.findById(classId);
    if (populate) {
        query = query.populate('teacherId', 'name email code').populate('students', 'name email code');
    }
    const cls = await query;
    if (!cls) return { status: 404, message: 'Không tìm thấy lớp học' };
    if (!canAccessClass(cls, user)) return { status: 403, message: 'Bạn không có quyền truy cập lớp học này' };
    return { cls };
};

module.exports = { formatClassDetail, loadClassDetail, findAccessibleClass };
