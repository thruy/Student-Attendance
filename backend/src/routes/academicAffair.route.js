const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const classController = require('../controllers/class.controller');
const attendanceController = require('../controllers/attendance.controller');
const examController = require('../controllers/exam.controller');
const examAttendanceController = require('../controllers/examAttendance.controller');
const reportController = require('../controllers/report.controller');
const faceController = require('../controllers/face.controller');
const roomController = require('../controllers/room.controller');
const projectController = require('../controllers/project.controller');
const { saveExamValidate } = require('../validation/examValidate');
const { roomValidate } = require('../validation/roomValidate');
const { verifyToken } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');
const { editUserValidate, addUserValidate, importUserValidate, createClassValidate, updateClassValidate } = require('../validation/adminValidate');

// giáo vụ: quản lý sinh viên, giảng viên, nhân viên, lớp học, lớp thi, phòng thi, lớp đồ án;
// chỉ xem kết quả điểm danh (hậu kiểm, không có route ghi), không xem đề tài / báo cáo / điểm đồ án
router.use(verifyToken, authorize('academic_affair'));

// quản lý sinh viên
router.get('/students', userController.getAllUsers('student'));
router.get('/students/:id', userController.getUserDetail('student'));
router.put('/students/:id', editUserValidate, userController.updateUser('student'));
router.put('/students/:id/reset-password', userController.resetPassword('student'));
router.post('/students', addUserValidate, userController.createUser('student'));
router.post('/students/import', importUserValidate, userController.importUsers('student'));
router.delete('/students/:id', userController.deleteStudent);
router.get('/students/:id/face/photo', faceController.getStudentFacePhoto);
router.delete('/students/:id/face', faceController.deleteStudentFace);

// quản lý giảng viên
router.get('/teachers', userController.getAllUsers('teacher'));
router.get('/teachers/:id', userController.getUserDetail('teacher'));
router.put('/teachers/:id', editUserValidate, userController.updateUser('teacher'));
router.put('/teachers/:id/reset-password', userController.resetPassword('teacher'));
router.post('/teachers', addUserValidate, userController.createUser('teacher'));
router.post('/teachers/import', importUserValidate, userController.importUsers('teacher'));
router.delete('/teachers/:id', userController.deleteTeacher);

// quản lý nhân viên
router.get('/staffs', userController.getAllUsers('staff'));
router.get('/staffs/:id', userController.getUserDetail('staff'));
router.put('/staffs/:id', editUserValidate, userController.updateUser('staff'));
router.put('/staffs/:id/reset-password', userController.resetPassword('staff'));
router.post('/staffs', addUserValidate, userController.createUser('staff'));
router.post('/staffs/import', importUserValidate, userController.importUsers('staff'));
router.delete('/staffs/:id', userController.deleteStaff);

// quản lý lớp học; chi tiết lớp kèm điểm danh các buổi học (chỉ xem)
router.get('/classes', classController.getAllClasses);
router.get('/classes/:classId', attendanceController.getClassAttendance);
router.post('/classes', createClassValidate, classController.createClass);
router.put('/classes/:classId', updateClassValidate, classController.updateClass);
router.delete('/classes/:classId', classController.deleteClass);
router.get('/classes/students/all', userController.getUsersForModal('student'));
router.get('/classes/teachers/all', userController.getUsersForModal('teacher'));
router.post('/classes/:classId/students', classController.addStudentsToClass);
router.delete('/classes/:classId/students/:studentId', classController.removeStudentFromClass);

// quản lý lớp thi, chia lớp thi
router.get('/classes/:classId/exam', examController.getClassExam);
router.put('/classes/:classId/exam', saveExamValidate, examController.saveClassExam);
router.delete('/classes/:classId/exam', examController.deleteClassExam);
// điểm danh lớp thi: chỉ xem
router.get('/classes/:classId/exam/rooms/:examCode/attendance', examAttendanceController.getRoomAttendance);

// báo cáo hậu kiểm điểm danh thi theo học kỳ (chỉ đọc)
router.get('/reports/exam-attendance', reportController.getExamAttendanceReport);

// quản lý phòng
router.get('/rooms', roomController.getRooms);
router.get('/rooms/:id', roomController.getRoomDetail);
router.post('/rooms', roomValidate, roomController.createRoom);
router.put('/rooms/:id', roomValidate, roomController.updateRoom);
router.delete('/rooms/:id', roomController.deleteRoom);

// quản lý lớp đồ án: thông tin lớp + danh sách sinh viên; không có đề tài / báo cáo / chấm điểm
router.get('/projects', projectController.getAllProjects);
router.get('/projects/:projectId', projectController.getProjectDetail);
router.post('/projects', projectController.createProject);
router.put('/projects/:projectId', projectController.updateProjectInfo);
router.delete('/projects/:projectId', projectController.deleteProject);
router.get('/projects/students/all', userController.getUsersForModal('student'));
router.get('/projects/teachers/all', userController.getUsersForModal('teacher'));
router.post('/projects/:projectId/students', projectController.addStudentsToProject);
router.delete('/projects/:projectId/students/:studentId', projectController.removeStudentFromProject);

module.exports = router;
