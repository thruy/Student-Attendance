const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const classController = require('../controllers/class.controller');
const attendanceController = require('../controllers/attendance.controller');
const projectController = require('../controllers/project.controller');
const examController = require('../controllers/exam.controller');
const examAttendanceController = require('../controllers/examAttendance.controller');
const reportController = require('../controllers/report.controller');
const faceController = require('../controllers/face.controller');
const roomController = require('../controllers/room.controller');
const { photoUpload, reportUpload } = require('../middleware/upload.middleware');
const { saveExamValidate } = require('../validation/examValidate');
const { roomValidate } = require('../validation/roomValidate');
const { verifyToken } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');
const { editUserValidate, addUserValidate, importUserValidate, createClassValidate, updateClassValidate } = require('../validation/adminValidate');

// mọi route admin đều cần đăng nhập với role admin
router.use(verifyToken, authorize('admin'));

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

// quản lý giáo vụ
router.get('/academic-affairs', userController.getAllUsers('academic_affair'));
router.get('/academic-affairs/:id', userController.getUserDetail('academic_affair'));
router.put('/academic-affairs/:id', editUserValidate, userController.updateUser('academic_affair'));
router.put('/academic-affairs/:id/reset-password', userController.resetPassword('academic_affair'));
router.post('/academic-affairs', addUserValidate, userController.createUser('academic_affair'));
router.delete('/academic-affairs/:id', userController.deleteAcademicAffair);

// quản lý lớp học
router.get('/classes', classController.getAllClasses);
router.get('/classes/:classId', attendanceController.getClassAttendance);
router.post('/classes', createClassValidate, classController.createClass);
router.put('/classes/:classId', updateClassValidate, classController.updateClass);
router.delete('/classes/:classId', classController.deleteClass);
router.get('/classes/students/all', userController.getUsersForModal('student'));
router.get('/classes/teachers/all', userController.getUsersForModal('teacher'));
router.post('/classes/:classId/students', classController.addStudentsToClass);
router.delete('/classes/:classId/students/:studentId', classController.removeStudentFromClass);
router.post('/classes/:classId/attendance', attendanceController.saveAttendance);
router.delete('/classes/:classId/attendance/:date', attendanceController.deleteAttendance);

router.get('/classes/:classId/exam', examController.getClassExam);
router.put('/classes/:classId/exam', saveExamValidate, examController.saveClassExam);
router.delete('/classes/:classId/exam', examController.deleteClassExam);
router.get('/classes/:classId/exam/rooms/:examCode/attendance', examAttendanceController.getRoomAttendance);
router.post('/classes/:classId/exam/rooms/:examCode/attendance', examAttendanceController.saveRoomAttendance);
router.post('/classes/:classId/exam/rooms/:examCode/face-checkin', photoUpload, examAttendanceController.faceCheckIn);
router.delete('/classes/:classId/exam/rooms/:examCode/attendance', examAttendanceController.deleteRoomAttendance);
// chốt / mở chốt điểm danh lớp thi (chỉ admin được mở chốt)
router.post('/classes/:classId/exam/rooms/:examCode/attendance/finalize', examAttendanceController.finalizeAttendance);
router.post('/classes/:classId/exam/rooms/:examCode/attendance/unfinalize', examAttendanceController.unfinalizeAttendance);
router.post('/classes/:classId/exam/rooms/:examCode/qr-session', examAttendanceController.startRoomQrSession);
router.post('/classes/:classId/exam/rooms/:examCode/qr-session/end', examAttendanceController.endRoomQrSession);

// báo cáo hậu kiểm điểm danh thi theo học kỳ (chỉ đọc)
router.get('/reports/exam-attendance', reportController.getExamAttendanceReport);

// quản lý phòng thi
router.get('/rooms', roomController.getRooms);
router.get('/rooms/:id', roomController.getRoomDetail);
router.post('/rooms', roomValidate, roomController.createRoom);
router.put('/rooms/:id', roomValidate, roomController.updateRoom);
router.delete('/rooms/:id', roomController.deleteRoom);

// quản lý lớp project
router.get('/projects', projectController.getAllProjects);
router.get('/projects/:projectId', projectController.getProjectDetail);
router.post('/projects', projectController.createProject);
router.put('/projects/:projectId', projectController.updateProjectInfo);
router.delete('/projects/:projectId', projectController.deleteProject);
router.get('/projects/students/all', userController.getUsersForModal('student'));
router.get('/projects/teachers/all', userController.getUsersForModal('teacher'));
router.post('/projects/:projectId/students', projectController.addStudentsToProject);
router.delete('/projects/:projectId/students/:studentId', projectController.removeStudentFromProject);
router.get('/projects/:projectId/students/:studentId/report', projectController.getReport);
router.put('/projects/:projectId/students/:studentId/report', reportUpload, projectController.uploadReport);
router.put('/projects/:projectId/students/:studentId/grade', projectController.gradeStudent);
router.put('/projects/:projectId/students/:studentId/title', projectController.updateTitleForStudent);

module.exports = router;
