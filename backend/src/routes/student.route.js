const express = require('express');
const route = express.Router();
const classController = require('../controllers/class.controller');
const attendanceController = require('../controllers/attendance.controller');
const projectController = require('../controllers/project.controller');
const examController = require('../controllers/exam.controller');
const faceController = require('../controllers/face.controller');
const { photoUpload, reportUpload } = require('../middleware/upload.middleware');
const { verifyToken } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

// mọi route sinh viên đều cần đăng nhập với role student
route.use(verifyToken, authorize('student'));

route.get('/timetable', classController.getMyTimetable);
route.get('/classes/:id/students', classController.getClassInfo);

// lớp đồ án: xem đề tài / điểm, nộp và xem lại báo cáo PDF của mình
route.get('/projects', projectController.getMyProjects);
route.get('/projects/:projectId/report', projectController.getReport);
route.put('/projects/:projectId/report', reportUpload, projectController.uploadReport);
route.get('/attendance/qr', attendanceController.getQrSessionInfo);
route.post('/attendance/qr', attendanceController.checkInByQr);
route.get('/exams', examController.getMyExams);

// ảnh khuôn mặt để điểm danh lớp thi, chỉ tải lên 1 lần
route.get('/face', faceController.getMyFace);
route.post('/face', photoUpload, faceController.uploadMyFace);
route.get('/face/photo', faceController.getMyFacePhoto);

module.exports = route;
