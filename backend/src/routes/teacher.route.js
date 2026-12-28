const express = require('express');
const route = express.Router();
const classController = require('../controllers/class.controller');
const attendanceController = require('../controllers/attendance.controller');
const projectController = require('../controllers/project.controller');
const examController = require('../controllers/exam.controller');
const examAttendanceController = require('../controllers/examAttendance.controller');
const { photoUpload, reportUpload } = require('../middleware/upload.middleware');
const { verifyToken } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

// mọi route giảng viên đều cần đăng nhập với role teacher
route.use(verifyToken, authorize('teacher'));

// xem thời khoá biểu của giảng viên
route.get('/timetable', classController.getMyTimetable);

// điểm danh lớp học
route.get('/timetable/:classId/attendance', attendanceController.getClassAttendance);
route.post('/timetable/attendance/save', attendanceController.saveAttendance);
route.post('/timetable/:classId/qr-session', attendanceController.startQrSession);
route.post('/timetable/:classId/qr-session/end', attendanceController.endQrSession);

// xem danh sách lớp thi của lớp mình dạy
route.get('/timetable/:classId/exam', examController.getClassExam);

// coi thi: cán bộ coi thi điểm danh, giảng viên của lớp chỉ xem
route.get('/exams', examController.getMyInvigilations);
route.get('/exams/:classId/rooms/:examCode/attendance', examAttendanceController.getRoomAttendance);
route.post('/exams/:classId/rooms/:examCode/attendance', examAttendanceController.saveRoomAttendance);
route.post('/exams/:classId/rooms/:examCode/attendance/finalize', examAttendanceController.finalizeAttendance);
route.post('/exams/:classId/rooms/:examCode/qr-session', examAttendanceController.startRoomQrSession);
route.post('/exams/:classId/rooms/:examCode/qr-session/end', examAttendanceController.endRoomQrSession);
route.post('/exams/:classId/rooms/:examCode/face-checkin', photoUpload, examAttendanceController.faceCheckIn);

// lớp đồ án mình phụ trách: giao đề tài, chấm điểm, xem / nộp thay báo cáo
route.get('/projects', projectController.getAllProjects);
route.get('/projects/:projectId', projectController.getProjectDetail);
route.get('/projects/:projectId/students/:studentId/report', projectController.getReport);
route.put('/projects/:projectId/students/:studentId/report', reportUpload, projectController.uploadReport);
route.put('/projects/:projectId/students/:studentId/grade', projectController.gradeStudent);
route.put('/projects/:projectId/students/:studentId/title', projectController.updateTitleForStudent);

module.exports = route;
