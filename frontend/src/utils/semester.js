// danh sách học kỳ cố định cho mọi ô chọn học kỳ (lọc danh sách, thêm/sửa lớp học, lớp đồ án, phòng thi)
// mới nhất đứng đầu; phải khớp SEMESTERS ở backend (backend/src/utils/semester.js), thêm học kỳ mới thì sửa cả hai nơi
export const SEMESTERS = ['20262', '20261', '20253', '20252', '20251', '20243', '20242', '20241'];

// học kỳ được chọn sẵn khi mở các trang danh sách
export const DEFAULT_SEMESTER = '20251';

// lựa chọn cho form sửa: học kỳ đang lưu không còn trong danh sách vẫn hiện được
export const semesterOptions = (current) => (current && !SEMESTERS.includes(current) ? [current, ...SEMESTERS] : SEMESTERS);
