const fs = require('fs/promises');
const path = require('path');

// báo cáo đồ án lưu ngoài thư mục public (gitignore), chỉ tải về qua API có kiểm tra quyền
const DEFAULT_REPORT_DIR = path.join(__dirname, '../../uploads/reports');
const reportDir = () => path.resolve(process.env.REPORT_UPLOAD_DIR || DEFAULT_REPORT_DIR);

// members[].fileUrl chỉ lưu tên file trong thư mục báo cáo, không lưu đường dẫn tuyệt đối
const reportPathOf = (fileName) => path.join(reportDir(), path.basename(fileName));

const saveReportFile = async (projectId, studentId, buffer) => {
    const fileName = `${projectId}-${studentId}-${Date.now()}.pdf`;
    await fs.mkdir(reportDir(), { recursive: true });
    await fs.writeFile(reportPathOf(fileName), buffer, { flag: 'wx' });
    return fileName;
};

const removeReportFile = (fileName) => (fileName ? fs.rm(reportPathOf(fileName), { force: true }) : Promise.resolve());

// thành viên đã có đề tài, báo cáo, điểm hoặc nhận xét thì coi là có dữ liệu phát sinh
const memberHasData = (m) => [m.title, m.fileUrl, m.score, m.comment, m.submittedAt].some(v => v != null && v !== '');

// thông tin báo cáo gửi về client, không gửi tên file nội bộ trên server
const formatReport = (m) => ({
    hasReport: !!m.fileUrl,
    originalFileName: m.fileUrl ? m.originalFileName : null,
    submittedAt: m.fileUrl ? m.submittedAt : null
});

// một thành viên trong chi tiết lớp đồ án, members.studentId cần populate
const formatMember = (m) => ({
    student: m.studentId && {
        _id: m.studentId._id,
        name: m.studentId.name,
        email: m.studentId.email,
        code: m.studentId.code
    },
    title: m.title,
    score: m.score,
    comment: m.comment,
    ...formatReport(m)
});

const collator = new Intl.Collator('vi');

// "Nguyễn Văn An" -> { given: 'An', family: 'Nguyễn Văn' }
const splitName = (name = '') => {
    const parts = name.trim().split(/\s+/);
    const given = parts.pop() || '';
    return { given, family: parts.join(' ') };
};

// thứ tự sinh viên trong lớp đồ án: tên -> họ đệm -> MSSV (giống compareVietnameseName ở frontend)
// members.studentId cần populate; thành viên mà tài khoản sinh viên không còn thì xếp cuối
const compareMembers = (a, b) => {
    if (!a.studentId || !b.studentId) return (a.studentId ? 0 : 1) - (b.studentId ? 0 : 1);
    const x = splitName(a.studentId.name);
    const y = splitName(b.studentId.name);
    return collator.compare(x.given, y.given)
        || collator.compare(x.family, y.family)
        || String(a.studentId.code).localeCompare(String(b.studentId.code));
};

module.exports = { reportPathOf, saveReportFile, removeReportFile, memberHasData, formatReport, formatMember, compareMembers };
