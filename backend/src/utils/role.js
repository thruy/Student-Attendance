// admin và giáo vụ cùng quản lý người dùng, lớp học, lớp thi, phòng thi
const MANAGER_ROLES = ['admin', 'academic_affair'];

const isManager = (user) => MANAGER_ROLES.includes(user?.role);

module.exports = { MANAGER_ROLES, isManager };
