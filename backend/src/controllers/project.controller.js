const mongoose = require('mongoose');
const User = require('../models/Users');
const Projects = require('../models/Project');
const {
    reportPathOf, saveReportFile, removeReportFile, memberHasData, formatReport, formatMember, compareMembers
} = require('../utils/project');
const { isAllowedSemester, SEMESTER_ERROR } = require('../utils/semester');

// các trường thông tin lớp đồ án được tạo/sửa, danh sách sinh viên quản lý qua API riêng
const PROJECT_FIELDS = ['subjectCode', 'name', 'projectCode', 'semester', 'teacherId'];
const MAX_TEXT_LENGTH = { subjectCode: 32, name: 200, projectCode: 32 };
const MAX_TITLE_LENGTH = 300;
const MAX_COMMENT_LENGTH = 2000;
const MAX_ADD_STUDENTS = 1000;
const NOT_FOUND = 'Không tìm thấy lớp đồ án';
const STALE = 'Dữ liệu vừa được người khác cập nhật, vui lòng tải lại trang';
// lớp đồ án đã có dữ liệu (đề tài / báo cáo / điểm của bất kỳ sinh viên nào) thì khóa: không sửa thông tin,
// không thêm / bớt sinh viên, không xóa lớp; chỉ mở khi chưa có sinh viên hoặc mới có danh sách sinh viên
const lockedMessage = (action) => `Lớp đồ án đã có đề tài, báo cáo hoặc điểm của sinh viên, không thể ${action}`;

const isId = (id) => mongoose.isValidObjectId(id);

// giảng viên chỉ thao tác trên đồ án mình phụ trách, admin / giáo vụ thao tác trên mọi đồ án
const projectScope = (req, projectId) => {
    const filter = { _id: projectId };
    if (req.user.role === 'teacher') filter.teacherId = req.user.userId;
    return filter;
};

// giáo vụ chỉ quản lý lớp đồ án (thông tin lớp, danh sách sinh viên), không xem đề tài / báo cáo / điểm của sinh viên
const canViewMemberData = (req) => req.user.role !== 'academic_affair';

// sinh viên chỉ thao tác trên báo cáo của chính mình, admin/giảng viên chọn sinh viên qua URL
const targetStudentId = (req) => (req.user.role === 'student' ? req.user.userId : req.params.studentId);

const findMember = (project, studentId) => project.members.find(m => String(m.studentId) === String(studentId));

// chuỗi không bắt buộc: bỏ khoảng trắng, rỗng -> null; trả về { value } hoặc { error }
const parseOptionalText = (value, max, label) => {
    if (value == null) return { value: null };
    if (typeof value !== 'string') return { error: `${label} không hợp lệ` };
    const text = value.trim();
    if (text.length > max) return { error: `${label} không được vượt quá ${max} ký tự` };
    return { value: text || null };
};

// điểm từ 0 đến 10 (làm tròn 2 chữ số), bỏ trống -> null (chưa chấm)
const parseScore = (value) => {
    if (value == null || value === '') return { value: null };
    const score = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
    if (!Number.isFinite(score) || score < 0 || score > 10) return { error: 'Điểm phải là số từ 0 đến 10' };
    return { value: Math.round(score * 100) / 100 };
};

// kiểm tra thông tin lớp đồ án; khi sửa truyền existing = lớp đang sửa ({ _id, semester }, chỉ kiểm tra trường được gửi)
// trả về { data } (đã chuẩn hóa) hoặc { error }
const parseProjectInfo = async (body, existing = null) => {
    const partial = !!existing;
    const excludeId = existing?._id ?? null;
    const data = {};
    for (const field of PROJECT_FIELDS) {
        const value = body[field];
        if (value === undefined && partial) continue;
        if (typeof value !== 'string' || !value.trim()) return { error: 'Thiếu thông tin bắt buộc' };
        data[field] = value.trim();
    }
    for (const [field, max] of Object.entries(MAX_TEXT_LENGTH)) {
        if (data[field] && data[field].length > max) return { error: `Thông tin không được vượt quá ${max} ký tự` };
    }
    // tạo mới phải thuộc danh sách học kỳ; sửa thì được giữ học kỳ đang lưu
    if (data.semester && !isAllowedSemester(data.semester, existing?.semester)) return { error: SEMESTER_ERROR };
    // unique index vẫn chặn khi 2 request cùng lúc (sendDuplicateOr500), kiểm tra trước để báo lỗi rõ ràng
    if (data.projectCode && await Projects.exists({ projectCode: data.projectCode, _id: { $ne: excludeId } })) {
        return { error: 'Mã lớp đồ án đã tồn tại' };
    }
    if (data.teacherId) {
        const teacher = isId(data.teacherId) && await User.exists({ _id: data.teacherId, role: 'teacher' });
        if (!teacher) return { error: 'Giảng viên không hợp lệ' };
    }
    return { data };
};

const sendDuplicateOr500 = (res, err) => {
    if (err.code === 11000) return res.status(400).json({ message: 'Mã lớp đồ án đã tồn tại' });
    console.error(err);
    return res.status(500).json({ message: 'Lỗi server' });
};

// Content-Disposition hiển thị PDF trên trình duyệt, giữ tên file tiếng Việt (filename* theo RFC 5987)
const contentDisposition = (fileName) => {
    const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    const encoded = encodeURIComponent(fileName).replace(/['()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    return `inline; filename="${ascii}"; filename*=UTF-8''${encoded}`;
};

// danh sách đồ án cho admin (tất cả) và giảng viên (đồ án mình phụ trách)
const getAllProjects = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const semester = req.query.semester;
        const filter = {};
        if (req.user.role === 'teacher') {
            filter.teacherId = req.user.userId;
        }
        if (semester) {
            filter.semester = semester;
        }

        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { projectCode: { $regex: search, $options: 'i' } },
                { subjectCode: { $regex: search, $options: 'i' } },
            ];
        }
        const total = await Projects.countDocuments(filter);
        const projects = await Projects.find(filter)
            .select('name subjectCode projectCode semester teacherId members')
            .populate('teacherId', 'name email')
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit);

        const withMemberData = canViewMemberData(req);
        const formattedProjects = projects.map(p => ({
            _id: p._id,
            name: p.name,
            subjectCode: p.subjectCode,
            projectCode: p.projectCode,
            semester: p.semester,
            teacher: p.teacherId,
            studentCount: p.members.length,
            ...(withMemberData && {
                submittedCount: p.members.filter(m => m.fileUrl).length,
                gradedCount: p.members.filter(m => m.score != null).length
            }),
            // còn thành viên có dữ liệu thì không sửa / xóa / thêm bớt sinh viên được (chỉ là cờ khóa, không lộ dữ liệu)
            hasData: p.members.some(memberHasData)
        }));

        res.status(200).json({
            projects: formattedProjects,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// danh sách đồ án của sinh viên đang đăng nhập, kèm đề tài/điểm/báo cáo của chính sinh viên đó
const getMyProjects = async (req, res) => {
    try {
        const studentId = req.user.userId;

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const search = req.query.search || '';
        const semester = req.query.semester;
        const filter = { 'members.studentId': studentId };
        if (semester) {
            filter.semester = semester;
        }

        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { projectCode: { $regex: search, $options: 'i' } },
                { subjectCode: { $regex: search, $options: 'i' } }
            ];
        }

        const total = await Projects.countDocuments(filter);
        const projects = await Projects.find(filter)
            .select('subjectCode name projectCode semester teacherId members')
            .populate('teacherId', 'name email')
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(limit);

        const formatted = projects.map(p => {
            const myMember = findMember(p, studentId);
            return {
                _id: p._id,
                subjectCode: p.subjectCode,
                name: p.name,
                projectCode: p.projectCode,
                semester: p.semester,
                teacher: p.teacherId,
                title: myMember?.title ?? null,
                score: myMember?.score ?? null,
                comment: myMember?.comment ?? null,
                ...formatReport(myMember || {})
            };
        });

        res.status(200).json({
            projects: formatted,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// chi tiết lớp đồ án, sinh viên xếp theo tên kiểu Việt Nam
// có ?limit thì members chỉ gồm sinh viên của trang ?page (kèm pagination), không có thì trả cả lớp, pagination = null
// studentCount / submittedCount / gradedCount luôn tính trên cả lớp
const getProjectDetail = async (req, res) => {
    try {
        const { projectId } = req.params;
        if (!isId(projectId)) return res.status(404).json({ message: NOT_FOUND });

        const project = await Projects.findOne(projectScope(req, projectId))
            .populate('teacherId', '_id name email code')
            .populate('members.studentId', '_id name email code');

        if (!project) {
            return res.status(404).json({ message: NOT_FOUND });
        }

        const members = [...project.members].sort(compareMembers);
        const total = members.length;
        const limit = parseInt(req.query.limit);
        let pageMembers = members;
        let pagination = null;
        if (limit > 0) {
            const page = Math.max(parseInt(req.query.page) || 1, 1);
            pageMembers = members.slice((page - 1) * limit, page * limit);
            pagination = { total, page, limit, totalPages: Math.ceil(total / limit) };
        }

        const withMemberData = canViewMemberData(req);
        res.json({
            project: {
                _id: project._id,
                subjectCode: project.subjectCode,
                name: project.name,
                projectCode: project.projectCode,
                semester: project.semester,
                teacher: project.teacherId,
                studentCount: total,
                ...(withMemberData && {
                    submittedCount: members.filter(m => m.fileUrl).length,
                    gradedCount: members.filter(m => m.score != null).length
                }),
                hasData: members.some(memberHasData),
                // giáo vụ chỉ nhận thông tin sinh viên, không có đề tài / báo cáo / điểm
                members: withMemberData
                    ? pageMembers.map(formatMember)
                    : pageMembers.map(m => ({ student: formatMember(m).student }))
            },
            pagination
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const createProject = async (req, res) => {
    try {
        const { data, error } = await parseProjectInfo(req.body);
        if (error) return res.status(400).json({ message: error });

        const project = await Projects.create({ ...data, members: [] });
        res.status(201).json({
            message: 'Tạo lớp đồ án thành công',
            project: { _id: project._id, projectCode: project.projectCode, name: project.name, semester: project.semester }
        });
    } catch (err) {
        sendDuplicateOr500(res, err);
    }
};

// chỉ sửa các trường thông tin lớp, không ghi đè danh sách sinh viên
// giống lớp học: chỉ sửa được khi lớp chưa có sinh viên hoặc mới chỉ có danh sách sinh viên (chưa có đề tài / báo cáo / điểm)
const updateProjectInfo = async (req, res) => {
    try {
        const { projectId } = req.params;
        if (!isId(projectId)) return res.status(404).json({ message: NOT_FOUND });

        const existing = await Projects.findById(projectId).select('semester members');
        if (!existing) {
            return res.status(404).json({ message: NOT_FOUND });
        }
        if (existing.members.some(memberHasData)) {
            return res.status(409).json({ message: lockedMessage('chỉnh sửa thông tin') });
        }

        const { data, error } = await parseProjectInfo(req.body, existing);
        if (error) return res.status(400).json({ message: error });

        const project = await Projects.findByIdAndUpdate(projectId, { $set: data }, { returnDocument: 'after', runValidators: true });
        if (!project) {
            return res.status(404).json({ message: NOT_FOUND });
        }

        res.json({ message: 'Cập nhật lớp đồ án thành công' });
    } catch (err) {
        sendDuplicateOr500(res, err);
    }
};

const deleteProject = async (req, res) => {
    try {
        const { projectId } = req.params;
        if (!isId(projectId)) return res.status(404).json({ message: NOT_FOUND });

        const project = await Projects.findById(projectId);
        if (!project) {
            return res.status(404).json({ message: NOT_FOUND });
        }
        // chỉ có danh sách sinh viên thì vẫn được xóa
        if (project.members.some(memberHasData)) {
            return res.status(409).json({ message: lockedMessage('xóa') });
        }
        await project.deleteOne();
        res.status(200).json({ message: 'Xóa lớp đồ án thành công' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// thêm nhiều sinh viên một lần: { studentIds: [...] }, sinh viên đã có trong lớp được bỏ qua
const addStudentsToProject = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { studentIds } = req.body;
        if (!isId(projectId)) return res.status(404).json({ message: NOT_FOUND });
        if (!Array.isArray(studentIds) || studentIds.length === 0 || studentIds.length > MAX_ADD_STUDENTS) {
            return res.status(400).json({ message: 'Danh sách sinh viên không hợp lệ' });
        }
        if (!studentIds.every(isId)) {
            return res.status(400).json({ message: 'Danh sách sinh viên không hợp lệ' });
        }

        const project = await Projects.findById(projectId);
        if (!project) {
            return res.status(404).json({ message: NOT_FOUND });
        }
        if (project.members.some(memberHasData)) {
            return res.status(409).json({ message: lockedMessage('thêm sinh viên') });
        }

        const ids = [...new Set(studentIds.map(String))];
        const studentCount = await User.countDocuments({ _id: { $in: ids }, role: 'student' });
        if (studentCount !== ids.length) {
            return res.status(400).json({ message: 'Có người dùng không phải sinh viên hoặc không tồn tại' });
        }

        const newIds = ids.filter(id => !findMember(project, id));
        if (newIds.length === 0) {
            return res.status(400).json({ message: 'Các sinh viên đã có trong lớp đồ án' });
        }

        // điều kiện $nin tránh 2 người cùng thêm một sinh viên hai lần
        const updated = await Projects.updateOne(
            { _id: projectId, 'members.studentId': { $nin: newIds } },
            { $push: { members: { $each: newIds.map(studentId => ({ studentId })) } } }
        );
        if (updated.modifiedCount === 0) {
            return res.status(409).json({ message: STALE });
        }
        res.json({ message: `Đã thêm ${newIds.length} sinh viên vào lớp đồ án`, addedCount: newIds.length });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const removeStudentFromProject = async (req, res) => {
    try {
        const { projectId, studentId } = req.params;
        if (!isId(projectId) || !isId(studentId)) return res.status(404).json({ message: NOT_FOUND });

        const project = await Projects.findById(projectId);
        if (!project) {
            return res.status(404).json({ message: NOT_FOUND });
        }

        if (!findMember(project, studentId)) {
            return res.status(404).json({ message: 'Sinh viên không tồn tại trong lớp đồ án' });
        }
        if (project.members.some(memberHasData)) {
            return res.status(409).json({ message: lockedMessage('xóa sinh viên') });
        }

        // chỉ xóa khi vẫn chưa có báo cáo / điểm (có người vừa nộp hoặc chấm xen vào thì không xóa)
        const updated = await Projects.updateOne(
            { _id: projectId, members: { $elemMatch: { studentId, fileUrl: null, score: null } } },
            { $pull: { members: { studentId } } }
        );
        if (updated.modifiedCount === 0) {
            return res.status(409).json({ message: STALE });
        }
        res.json({ message: 'Xóa sinh viên khỏi lớp đồ án thành công' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

// nộp báo cáo PDF (file đã qua reportUpload): sinh viên nộp của mình, admin/giảng viên nộp thay sinh viên trong URL
// sinh viên không nộp lại được khi đã có điểm; nộp lại thì file cũ bị xóa
const uploadReport = async (req, res) => {
    let fileName = null;
    try {
        const { projectId } = req.params;
        const studentId = targetStudentId(req);
        const isStudent = req.user.role === 'student';
        if (!isId(projectId) || !isId(studentId)) return res.status(404).json({ message: NOT_FOUND });

        const project = await Projects.findOne({ ...projectScope(req, projectId), 'members.studentId': studentId });
        const member = project && findMember(project, studentId);
        if (!member) {
            return res.status(404).json({ message: 'Không tìm thấy lớp đồ án hoặc sinh viên không thuộc lớp đồ án' });
        }
        if (isStudent && member.score != null) {
            return res.status(409).json({ message: 'Báo cáo đã được chấm điểm, không thể nộp lại' });
        }

        fileName = await saveReportFile(projectId, studentId, req.file.buffer);
        const now = new Date();
        const originalFileName = req.file.originalname;

        // chỉ ghi đè đúng phiên bản đã đọc (cùng file cũ, sinh viên: vẫn chưa có điểm)
        const memberFilter = { studentId, fileUrl: member.fileUrl ?? null };
        if (isStudent) memberFilter.score = null;
        const updated = await Projects.updateOne(
            { ...projectScope(req, projectId), members: { $elemMatch: memberFilter } },
            {
                $set: {
                    'members.$.fileUrl': fileName,
                    'members.$.originalFileName': originalFileName,
                    'members.$.submittedAt': now
                }
            }
        );
        if (updated.modifiedCount === 0) {
            await removeReportFile(fileName);
            return res.status(409).json({ message: STALE });
        }

        await removeReportFile(member.fileUrl).catch(err => console.error('Lỗi khi xóa báo cáo cũ:', err));
        res.json({
            message: 'Nộp báo cáo thành công',
            report: formatReport({ fileUrl: fileName, originalFileName, submittedAt: now })
        });
    } catch (err) {
        await removeReportFile(fileName).catch(() => {});
        console.error(err);
        res.status(500).json({ message: 'Lỗi khi nộp báo cáo' });
    }
};

// tải / xem báo cáo PDF qua API có kiểm tra quyền (sinh viên: của mình, giảng viên: lớp mình phụ trách, admin: mọi lớp)
const getReport = async (req, res) => {
    try {
        const { projectId } = req.params;
        const studentId = targetStudentId(req);
        if (!isId(projectId) || !isId(studentId)) return res.status(404).json({ message: NOT_FOUND });

        const project = await Projects.findOne({ ...projectScope(req, projectId), 'members.studentId': studentId });
        if (!project) {
            return res.status(404).json({ message: 'Không tìm thấy lớp đồ án hoặc sinh viên không thuộc lớp đồ án' });
        }
        const member = findMember(project, studentId);
        if (!member?.fileUrl) {
            return res.status(404).json({ message: 'Sinh viên chưa nộp báo cáo' });
        }

        res.set({
            'Cache-Control': 'private, no-store',
            'Content-Type': 'application/pdf',
            'Content-Disposition': contentDisposition(member.originalFileName || 'bao-cao.pdf')
        });
        res.sendFile(reportPathOf(member.fileUrl), (err) => {
            if (err && !res.headersSent) res.status(404).json({ message: 'Không tìm thấy file báo cáo' });
        });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi tải báo cáo' });
    }
};

// chấm điểm: { score: 0-10 | null, comment }, score null = bỏ điểm
const gradeStudent = async (req, res) => {
    try {
        const { projectId, studentId } = req.params;
        if (!isId(projectId) || !isId(studentId)) return res.status(404).json({ message: NOT_FOUND });

        const score = parseScore(req.body.score);
        if (score.error) return res.status(400).json({ message: score.error });
        const comment = parseOptionalText(req.body.comment, MAX_COMMENT_LENGTH, 'Nhận xét');
        if (comment.error) return res.status(400).json({ message: comment.error });

        const updated = await Projects.updateOne(
            { ...projectScope(req, projectId), 'members.studentId': studentId },
            { $set: { 'members.$.score': score.value, 'members.$.comment': comment.value } }
        );
        if (updated.matchedCount === 0) {
            return res.status(404).json({ message: 'Không tìm thấy sinh viên trong lớp đồ án' });
        }

        res.json({ message: 'Chấm điểm thành công' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

const updateTitleForStudent = async (req, res) => {
    try {
        const { projectId, studentId } = req.params;
        if (!isId(projectId) || !isId(studentId)) return res.status(404).json({ message: NOT_FOUND });

        const title = parseOptionalText(req.body.title, MAX_TITLE_LENGTH, 'Đề tài');
        if (title.error) return res.status(400).json({ message: title.error });

        const updated = await Projects.updateOne(
            { ...projectScope(req, projectId), 'members.studentId': studentId },
            { $set: { 'members.$.title': title.value } }
        );
        if (updated.matchedCount === 0) {
            return res.status(404).json({ message: 'Không tìm thấy sinh viên trong lớp đồ án' });
        }
        res.json({ message: 'Cập nhật đề tài thành công' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
};

module.exports = {
    getAllProjects, getMyProjects, getProjectDetail,
    createProject, updateProjectInfo, deleteProject,
    addStudentsToProject, removeStudentFromProject,
    uploadReport, getReport, gradeStudent, updateTitleForStudent
};
