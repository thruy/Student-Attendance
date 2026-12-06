// admin và giáo vụ cùng quản lý người dùng, lớp học, lớp thi, phòng thi
const MANAGER_ROLES = ['admin', 'academic_affair'];

// các role có thể được phân công coi thi (điểm danh lớp thi): giảng viên và nhân viên của trường
const INVIGILATOR_ROLES = ['teacher', 'staff'];

const isManager = (user) => MANAGER_ROLES.includes(user?.role);
const isInvigilatorRole = (user) => INVIGILATOR_ROLES.includes(user?.role);

module.exports = { MANAGER_ROLES, INVIGILATOR_ROLES, isManager, isInvigilatorRole };
