const express = require('express');
const route = express.Router();
const examController = require('../controllers/exam.controller');
const examAttendanceController = require('../controllers/examAttendance.controller');
const { photoUpload } = require('../middleware/upload.middleware');
const { verifyToken } = require('../middleware/auth.middleware');
const { authorize } = require('../middleware/role.middleware');

// nhân viên của trường: hiện chỉ có chức năng coi thi, dùng chung controller với giảng viên
route.use(verifyToken, authorize('staff'));

// coi thi: chỉ điểm danh được các lớp thi được phân công
route.get('/exams', examController.getMyInvigilations);
route.get('/exams/:classId/rooms/:examCode/attendance', examAttendanceController.getRoomAttendance);
route.post('/exams/:classId/rooms/:examCode/attendance', examAttendanceController.saveRoomAttendance);
route.post('/exams/:classId/rooms/:examCode/attendance/finalize', examAttendanceController.finalizeAttendance);
route.post('/exams/:classId/rooms/:examCode/qr-session', examAttendanceController.startRoomQrSession);
route.post('/exams/:classId/rooms/:examCode/qr-session/end', examAttendanceController.endRoomQrSession);
route.post('/exams/:classId/rooms/:examCode/face-checkin', photoUpload, examAttendanceController.faceCheckIn);

module.exports = route;
