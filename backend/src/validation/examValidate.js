const { body } = require('express-validator');
const { validate } = require('./validate');
const { dateKeyInVN } = require('../utils/attendance');

// lưu toàn bộ kết quả chia lớp thi của một lớp học
const saveExamValidate = [
    // phiên bản (updatedAt) của bản đã tải, null = lớp học chưa được chia lớp thi
    body('updatedAt')
        .optional({ values: 'null' })
        .isISO8601().withMessage('Phiên bản danh sách lớp thi không hợp lệ'),
    body('rooms')
        .isArray({ min: 1 }).withMessage('Phải có ít nhất một lớp thi')
        .custom(rooms => {
            const codes = rooms.map(r => String(r?.examCode ?? '').trim());
            if (new Set(codes).size !== codes.length) { throw new Error('Mã lớp thi bị trùng'); }
            return true;
        }),
    body('rooms.*.examCode')
        .isString().withMessage('Mã lớp thi không hợp lệ')
        .trim()
        .notEmpty().withMessage('Mã lớp thi không được để trống'),
    body('rooms.*.roomId')
        .notEmpty().withMessage('Chưa chọn phòng thi')
        .bail()
        .isMongoId().withMessage('Phòng thi không hợp lệ'),
    body('rooms.*.startTime')
        .isISO8601().withMessage('Thời gian bắt đầu không hợp lệ'),
    body('rooms.*.endTime')
        .isISO8601().withMessage('Thời gian kết thúc không hợp lệ')
        .custom((value, { req, path }) => {
            const index = Number(path.match(/\d+/)[0]);
            const startTime = new Date(req.body.rooms[index].startTime);
            if (new Date(value) <= startTime) {
                throw new Error('Thời gian kết thúc phải sau thời gian bắt đầu');
            }
            // ngày thi dùng để giới hạn thời gian điểm danh
            if (!isNaN(startTime) && dateKeyInVN(value) !== dateKeyInVN(startTime)) {
                throw new Error('Thời gian bắt đầu và kết thúc phải trong cùng một ngày');
            }
            return true;
        }),
    body('rooms.*.invigilators')
        .isArray().withMessage('Danh sách cán bộ coi thi không hợp lệ'),
    body('rooms.*.invigilators.*')
        .isMongoId().withMessage('Cán bộ coi thi không hợp lệ'),
    body('rooms.*.students')
        .isArray().withMessage('Danh sách sinh viên không hợp lệ')
        .bail()
        .isArray({ min: 1 }).withMessage('Lớp thi chưa có sinh viên'),
    body('rooms.*.students.*')
        .isMongoId().withMessage('Sinh viên không hợp lệ'),
    validate
];

module.exports = { saveExamValidate };
