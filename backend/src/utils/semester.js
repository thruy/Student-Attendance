// danh sách học kỳ được phép khi tạo / sửa lớp học và lớp đồ án
const SEMESTERS = ['20262', '20261', '20253', '20252', '20251', '20243', '20242', '20241'];

const SEMESTER_ERROR = 'Học kỳ không hợp lệ';

// tạo mới: phải thuộc danh sách; sửa: giữ nguyên học kỳ đang lưu (kể cả đã bỏ khỏi danh sách) cũng được
const isAllowedSemester = (value, current = null) => SEMESTERS.includes(value) || (current != null && value === current);

module.exports = { SEMESTERS, SEMESTER_ERROR, isAllowedSemester };
