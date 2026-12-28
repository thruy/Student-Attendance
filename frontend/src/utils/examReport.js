// báo cáo hậu kiểm điểm danh thi: nhãn hiển thị + xuất Excel (backend utils/examReport.js)
import { loadExcelJS, saveWorkbook } from './excel';
import { ATTENDANCE_STATUS, compareVietnameseName, formatDateTime, formatTime } from './exam';

// mức độ cảnh báo, theo thứ tự nghiêm trọng giảm dần
export const REPORT_LEVELS = {
    danger: { label: 'Nghiêm trọng', bg: 'danger' },
    warning: { label: 'Cần xem lại', bg: 'warning' },
    info: { label: 'Lưu ý', bg: 'info' }
};

export const WARNING_TYPES = {
    REOPENED: 'Mở chốt chưa chốt lại',
    NO_ATTENDANCE: 'Không điểm danh',
    NOT_TAKEN: 'Sinh viên không được điểm danh',
    HIGH_ABSENT: 'Tỷ lệ vắng cao',
    OUT_OF_TIME: 'Điểm danh ngoài giờ thi',
    FACE_NEAR_THRESHOLD: 'Khuôn mặt sát ngưỡng',
    UNFINALIZED: 'Từng mở chốt',
    QR_NO_LOCATION: 'QR không kiểm tra vị trí',
    NOT_INVIGILATOR: 'Người điểm danh không coi thi'
};

export const ABSENT_REASONS = {
    absent: 'Bị đánh vắng',
    not_taken: 'Không được điểm danh (ghi vắng khi chốt)'
};

// YYYY-MM-DD -> dd/mm/yyyy
export const formatDateKey = (key) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
    return match ? `${match[3]}/${match[2]}/${match[1]}` : key;
};

export const formatRate = (part, total) => (total ? `${Math.round(part / total * 1000) / 10}%` : '-');

// danh sách sinh viên vắng: theo lớp thi (giờ thi, mã), trong lớp thi theo tên tiếng Việt
export const sortAbsentStudents = (list) => [...list].sort((a, b) =>
    new Date(a.startTime) - new Date(b.startTime)
    || a.examCode.localeCompare(b.examCode)
    || compareVietnameseName(a.student, b.student));

const examTime = (item) => `${formatTime(item.startTime)} - ${formatTime(item.endTime)}`;

const addSheet = (workbook, name, columns, rows) => {
    const sheet = workbook.addWorksheet(name);
    sheet.columns = columns;
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    rows.forEach(row => sheet.addRow(row));
    return sheet;
};

// xuất toàn bộ báo cáo (không phụ thuộc bộ lọc trên trang) thành 4 sheet
export const downloadExamAttendanceReport = async (report) => {
    const ExcelJS = await loadExcelJS();
    const workbook = new ExcelJS.Workbook();
    const { summary, rules } = report;

    addSheet(workbook, 'Tổng quan', [
        { header: 'Chỉ số', key: 'label', width: 48 },
        { header: 'Giá trị', key: 'value', width: 24 }
    ], [
        { label: 'Học kỳ', value: report.semester },
        { label: 'Thời điểm xuất', value: formatDateTime(new Date()) },
        { label: 'Số lớp thi', value: summary.examCount },
        { label: 'Đã chốt', value: summary.finalized },
        { label: 'Đã mở chốt, chưa chốt lại', value: summary.reopened },
        { label: 'Đang điểm danh', value: summary.open },
        { label: 'Chưa điểm danh', value: summary.none },
        { label: 'Tổng lượt sinh viên dự thi', value: summary.students },
        { label: 'Có mặt', value: summary.present },
        { label: 'Vắng - bị đánh vắng', value: summary.absent },
        { label: 'Vắng - không được điểm danh (ghi vắng khi chốt)', value: summary.notTaken },
        { label: 'Chưa điểm danh (lớp thi chưa chốt)', value: summary.pending },
        { label: 'Tỷ lệ có mặt', value: formatRate(summary.present, summary.students) },
        { label: 'Cảnh báo nghiêm trọng', value: summary.warnings.danger },
        { label: 'Cảnh báo cần xem lại', value: summary.warnings.warning },
        { label: 'Lưu ý', value: summary.warnings.info },
        { label: 'Ngưỡng: điểm danh sớm hơn giờ thi (phút)', value: rules.earlyMinutes },
        { label: 'Ngưỡng: độ lệch khuôn mặt cần xem lại', value: rules.faceNearThreshold },
        { label: 'Ngưỡng: tỷ lệ vắng cao', value: formatRate(rules.highAbsentRate, 1) }
    ]);

    addSheet(workbook, 'Lớp thi', [
        { header: 'STT', key: 'index', width: 6 },
        { header: 'Mã học phần', key: 'subjectCode', width: 14 },
        { header: 'Học phần', key: 'subjectName', width: 30 },
        { header: 'Mã lớp học', key: 'classCode', width: 12, style: { numFmt: '@' } },
        { header: 'Mã lớp thi', key: 'examCode', width: 16 },
        { header: 'Phòng thi', key: 'room', width: 12 },
        { header: 'Ngày thi', key: 'date', width: 12 },
        { header: 'Giờ thi', key: 'time', width: 14 },
        { header: 'Cán bộ coi thi', key: 'invigilators', width: 34 },
        { header: 'Sĩ số', key: 'total', width: 8 },
        { header: 'Có mặt', key: 'present', width: 9 },
        { header: 'Bị đánh vắng', key: 'absent', width: 13 },
        { header: 'Không được điểm danh', key: 'notTaken', width: 20 },
        { header: 'Chưa điểm danh', key: 'pending', width: 15 },
        { header: 'Tỷ lệ có mặt', key: 'rate', width: 12 },
        { header: 'Trạng thái', key: 'status', width: 16 },
        { header: 'Chốt lúc', key: 'finalizedAt', width: 18 },
        { header: 'Chốt bởi', key: 'finalizedBy', width: 24 },
        { header: 'Số cảnh báo', key: 'warningCount', width: 12 }
    ], report.rooms.map((r, i) => ({
        ...r,
        index: i + 1,
        date: formatDateKey(r.date),
        time: examTime(r),
        invigilators: r.invigilators.join(', '),
        rate: formatRate(r.present, r.total),
        status: ATTENDANCE_STATUS[r.status]?.label ?? r.status,
        finalizedAt: r.finalizedAt ? formatDateTime(r.finalizedAt) : '',
        finalizedBy: r.status !== 'finalized' ? '' : (r.finalizedBy ?? 'Hệ thống (tự chốt)')
    })));

    addSheet(workbook, 'Sinh viên vắng thi', [
        { header: 'STT', key: 'index', width: 6 },
        { header: 'Mã số sinh viên', key: 'code', width: 16, style: { numFmt: '@' } },
        { header: 'Họ và tên', key: 'name', width: 28 },
        { header: 'Mã học phần', key: 'subjectCode', width: 14 },
        { header: 'Học phần', key: 'subjectName', width: 30 },
        { header: 'Mã lớp học', key: 'classCode', width: 12, style: { numFmt: '@' } },
        { header: 'Mã lớp thi', key: 'examCode', width: 16 },
        { header: 'Phòng thi', key: 'room', width: 12 },
        { header: 'Ngày thi', key: 'date', width: 12 },
        { header: 'Lý do', key: 'reason', width: 40 }
    ], sortAbsentStudents(report.absentStudents).map((a, i) => ({
        ...a,
        index: i + 1,
        code: a.student.code,
        name: a.student.name,
        date: formatDateKey(a.date),
        reason: ABSENT_REASONS[a.reason] ?? a.reason
    })));

    addSheet(workbook, 'Cảnh báo', [
        { header: 'STT', key: 'index', width: 6 },
        { header: 'Mức độ', key: 'level', width: 14 },
        { header: 'Loại', key: 'type', width: 30 },
        { header: 'Mã lớp thi', key: 'examCode', width: 16 },
        { header: 'Mã lớp học', key: 'classCode', width: 12, style: { numFmt: '@' } },
        { header: 'Học phần', key: 'subjectName', width: 30 },
        { header: 'Ngày thi', key: 'date', width: 12 },
        { header: 'Sinh viên', key: 'student', width: 32 },
        { header: 'Nội dung', key: 'message', width: 70 }
    ], report.warnings.map((w, i) => ({
        ...w,
        index: i + 1,
        level: REPORT_LEVELS[w.level]?.label ?? w.level,
        type: WARNING_TYPES[w.type] ?? w.type,
        date: formatDateKey(w.date),
        student: w.student ? `${w.student.code} - ${w.student.name}` : ''
    })));

    await saveWorkbook(workbook, `hau-kiem-diem-danh-thi-${report.semester}.xlsx`);
};
