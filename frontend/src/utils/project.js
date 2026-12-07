// lớp đồ án: học kỳ, điểm, kiểm tra file báo cáo (khớp với backend)
export const PROJECT_SEMESTERS = ['20252', '20251', '20243', '20242', '20241', '20233', '20232', '20231'];
export const DEFAULT_PROJECT_SEMESTER = '20251';

export const MAX_REPORT_MB = 20;

// chỉ nhận PDF tối đa 20MB, trả về thông báo lỗi hoặc '' nếu hợp lệ (backend kiểm tra lại chữ ký file)
export const validateReportFile = (file) => {
    if (!file) return 'Vui lòng chọn file báo cáo';
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) return 'Báo cáo phải ở định dạng PDF';
    if (file.size > MAX_REPORT_MB * 1024 * 1024) return `File báo cáo không được vượt quá ${MAX_REPORT_MB}MB`;
    return '';
};

export const formatScore = (score) => (score == null ? '' : String(score));

// điểm nhập trong form: bỏ trống = chưa chấm; trả về { value } hoặc { error }
export const parseScoreInput = (text) => {
    const value = String(text ?? '').trim().replace(',', '.');
    if (!value) return { value: null };
    const score = Number(value);
    if (!Number.isFinite(score) || score < 0 || score > 10) return { error: 'Điểm phải thuộc từ 0 đến 10' };
    return { value: score };
};
