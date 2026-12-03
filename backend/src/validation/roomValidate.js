const { body } = require('express-validator');
const { validate } = require('./validate');

const roomValidate = [
    body('code')
        .isString().withMessage('Mã phòng không hợp lệ')
        .trim()
        .notEmpty().withMessage('Mã phòng không được để trống')
        .isLength({ max: 32 }).withMessage('Mã phòng tối đa 32 kí tự'),
    body('name')
        .isString().withMessage('Tên phòng không hợp lệ')
        .trim()
        .notEmpty().withMessage('Tên phòng không được để trống')
        .isLength({ max: 64 }).withMessage('Tên phòng tối đa 64 kí tự'),
    body('capacity')
        .notEmpty().withMessage('Sức chứa không được để trống')
        .bail()
        .isInt({ min: 1 }).withMessage('Sức chứa phải là số nguyên lớn hơn 0')
        .toInt(),
    body('building')
        .optional({ values: 'null' })
        .isString().withMessage('Tòa nhà không hợp lệ')
        .trim()
        .isLength({ max: 32 }).withMessage('Tòa nhà tối đa 32 kí tự'),
    body('description')
        .optional({ values: 'null' })
        .isString().withMessage('Mô tả không hợp lệ')
        .trim()
        .isLength({ max: 256 }).withMessage('Mô tả tối đa 256 kí tự'),
    body('active')
        .exists({ values: 'null' }).withMessage('Trạng thái không được để trống')
        .bail()
        .isBoolean({ strict: true }).withMessage('Trạng thái không hợp lệ'),
    validate
];

module.exports = { roomValidate };
