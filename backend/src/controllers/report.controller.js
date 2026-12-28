const { buildExamAttendanceReport } = require('../utils/examReport');

// báo cáo hậu kiểm điểm danh thi theo học kỳ (admin, giáo vụ), chỉ đọc
// học kỳ không bắt buộc thuộc SEMESTERS để vẫn xem được báo cáo của học kỳ cũ
const getExamAttendanceReport = async (req, res) => {
    try {
        const { semester } = req.query;
        if (typeof semester !== 'string' || !/^\d{5}$/.test(semester)) {
            return res.status(400).json({ message: 'Học kỳ không hợp lệ' });
        }
        res.status(200).json(await buildExamAttendanceReport(semester));
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi tạo báo cáo hậu kiểm điểm danh thi', error: err.message });
    }
};

module.exports = { getExamAttendanceReport };
