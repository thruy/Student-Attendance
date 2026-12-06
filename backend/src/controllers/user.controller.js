const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const User = require('../models/Users');
const Classes = require('../models/Classes');
const Attendances = require('../models/Attendances');
const Projects = require('../models/Project');
const ExamClasses = require('../models/ExamClasses');
const { removeFacePhoto } = require('../utils/face');

const DEFAULT_PASSWORD = '123456';
// số dòng tối đa mỗi lần nhập Excel
const MAX_IMPORT_ROWS = 1000;

// khác biệt giữa quản lý sinh viên và giảng viên (giữ nguyên key trong response cho frontend)
const ROLES = {
    student: {
        listKey: 'students',
        detailKey: 'student',
        label: 'sinh viên',
        codeLabel: 'MSSV',
        editableFields: ['name', 'code', 'email', 'dob', 'gender', 'ethnic', 'school', 'branch', 'className', 'trainingSystem', 'hometown', 'identificationNumber', 'phone']
    },
    teacher: {
        listKey: 'teachers',
        detailKey: 'teacher',
        label: 'giảng viên',
        codeLabel: 'Mã giảng viên',
        editableFields: ['name', 'code', 'email', 'dob', 'gender', 'ethnic', 'school', 'branch', 'trainingSystem', 'hometown', 'identificationNumber', 'phone']
    },
    // nhân viên của trường, hiện chỉ có chức năng coi thi
    staff: {
        listKey: 'staffs',
        detailKey: 'staff',
        label: 'nhân viên',
        codeLabel: 'Mã nhân viên',
        editableFields: ['name', 'code', 'email', 'dob', 'gender', 'ethnic', 'school', 'branch', 'trainingSystem', 'hometown', 'identificationNumber', 'phone']
    },
    // giáo vụ, chỉ admin quản lý
    academic_affair: {
        listKey: 'academicAffairs',
        detailKey: 'academicAffair',
        label: 'giáo vụ',
        codeLabel: 'Mã cán bộ',
        editableFields: ['name', 'code', 'email', 'dob', 'gender', 'ethnic', 'school', 'branch', 'trainingSystem', 'hometown', 'identificationNumber', 'phone']
    }
};

// khóa học của sinh viên tính từ MSSV, vd 20215xxx -> 21 + 45 = 66
const schoolYearFromCode = (code) => {
    const year = parseInt(String(code).substring(2, 4), 10);
    return isNaN(year) ? null : year + 45;
};

const getAllUsers = (role) => async (req, res) => {
    const { listKey } = ROLES[role];
    try {
        let { page = 1, limit = 8, search = '' } = req.query;
        page = parseInt(page);
        limit = parseInt(limit);

        const query = { role };
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { code: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        const total = await User.countDocuments(query);
        const users = await User.find(query)
            .select('name code email')
            .sort({ code: 1 })
            .skip((page - 1) * limit)
            .limit(limit);

        res.json({
            [listKey]: users,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi server' });
    }
};

const getUserDetail = (role) => async (req, res) => {
    const { detailKey, label } = ROLES[role];
    try {
        const { id } = req.params;
        const user = await User.findOne({ _id: id, role }).select('-password +faceData');
        if (!user) {
            return res.status(404).json({ message: `Không tìm thấy ${label}` });
        }
        // chỉ trả trạng thái đăng ký khuôn mặt, không trả embedding/đường dẫn ảnh
        const { faceData, ...detail } = user.toObject();
        res.status(200).json({
            [detailKey]: {
                ...detail,
                faceRegistered: !!faceData?.embedding?.length,
                faceRegisteredAt: faceData?.registeredAt || null
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

const createUser = (role) => async (req, res) => {
    const { detailKey, label, codeLabel } = ROLES[role];
    try {
        const { name, code, email, dob, gender } = req.body;
        // check bắt buộc
        if (!name || !code || !email) {
            return res.status(400).json({ message: 'Thiếu thông tin tên/code/email' });
        }

        const existed = await User.findOne({ $or: [{ code }, { email }] });
        if (existed) {
            return res.status(400).json({ message: `${codeLabel} hoặc email đã tồn tại` });
        }

        // tạo mật khẩu mặc định
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, salt);

        const user = await User.create({
            name, code, email, password: hashedPassword, role, dob, gender,
            schoolYear: role === 'student' ? schoolYearFromCode(code) : undefined
        });

        res.status(201).json({
            message: `Thêm ${label} thành công`,
            [detailKey]: {
                id: user._id,
                name: user.name,
                code: user.code,
                email: user.email
            }
        });
    } catch (error) {
        console.error(error);
        if (error.code === 11000) {
            return res.status(400).json({ message: `${codeLabel} hoặc email đã tồn tại` });
        }
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// nhập danh sách từ Excel: frontend đọc file và gửi { rows: [{ name, code, email, gender, dob }], dryRun }
// dòng lỗi (sai định dạng, trùng trong file, đã tồn tại) bị bỏ qua, các dòng hợp lệ vẫn được thêm
// dryRun = true: chỉ kiểm tra, không ghi; results[i] = { errors: { field: message }, created } theo thứ tự rows
const importUsers = (role) => async (req, res) => {
    const { label, codeLabel } = ROLES[role];
    try {
        const { rows, dryRun } = req.body;
        if (!Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ message: 'File không có dòng dữ liệu nào' });
        }
        if (rows.length > MAX_IMPORT_ROWS) {
            return res.status(400).json({ message: `Mỗi lần chỉ nhập tối đa ${MAX_IMPORT_ROWS} dòng` });
        }
        if (rows.some(row => !row || typeof row !== 'object')) {
            return res.status(400).json({ message: 'Dữ liệu nhập không hợp lệ' });
        }

        // lỗi định dạng từ importUserValidate (path dạng rows[3].email), giữ lỗi đầu tiên của mỗi trường
        const errors = rows.map(() => ({}));
        for (const err of validationResult(req).array()) {
            const match = /^rows\[(\d+)\]\.(\w+)$/.exec(err.path);
            if (match && !errors[match[1]][match[2]]) errors[match[1]][match[2]] = err.msg;
        }
        const valueOf = (i, field) => String(rows[i][field]);
        const checkedIndexes = (field) => rows.map((_, i) => i).filter(i => !errors[i][field]);

        // đã tồn tại trong hệ thống (code/email unique trên mọi role, giống createUser)
        const existed = await User.find({
            $or: [
                { code: { $in: checkedIndexes('code').map(i => valueOf(i, 'code')) } },
                { email: { $in: checkedIndexes('email').map(i => valueOf(i, 'email')) } }
            ]
        }).select('code email').lean();
        const existedValues = { code: new Set(existed.map(u => u.code)), email: new Set(existed.map(u => u.email)) };
        const fieldLabels = { code: codeLabel, email: 'Email' };
        for (const field of ['code', 'email']) {
            const firstIndex = new Map();
            for (const i of checkedIndexes(field)) {
                const value = valueOf(i, field);
                if (existedValues[field].has(value)) {
                    errors[i][field] = `${fieldLabels[field]} đã tồn tại`;
                } else if (firstIndex.has(value)) {
                    // trùng trong file: giữ dòng đầu tiên, bỏ các dòng sau
                    errors[i][field] = `${fieldLabels[field]} bị trùng trong file`;
                } else {
                    firstIndex.set(value, i);
                }
            }
        }

        const results = errors.map(rowErrors => ({ errors: rowErrors, created: false }));
        const validIndexes = rows.map((_, i) => i).filter(i => Object.keys(errors[i]).length === 0);

        if (!dryRun && validIndexes.length > 0) {
            // cùng mật khẩu mặc định nên chỉ hash một lần cho cả file
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, salt);
            const docs = validIndexes.map(i => {
                const { name, email, dob, gender } = rows[i];
                const code = valueOf(i, 'code');
                return {
                    _id: new mongoose.Types.ObjectId(),
                    name, code, email, password: hashedPassword, role, dob, gender,
                    schoolYear: role === 'student' ? schoolYearFromCode(code) : undefined
                };
            });
            try {
                await User.insertMany(docs, { ordered: false });
            } catch (error) {
                // trùng do người khác vừa thêm cùng lúc: các dòng còn lại vẫn được thêm, dòng lỗi xác định bên dưới
                if (!error.writeErrors) throw error;
            }
            const insertedIds = new Set((await User.find({ _id: { $in: docs.map(d => d._id) } }).distinct('_id')).map(String));
            docs.forEach((doc, k) => {
                const result = results[validIndexes[k]];
                if (insertedIds.has(String(doc._id))) result.created = true;
                else result.errors.row = `${codeLabel} hoặc email đã tồn tại`;
            });
        }

        const createdCount = results.filter(r => r.created).length;
        res.status(200).json({
            message: dryRun
                ? `${validIndexes.length}/${rows.length} dòng hợp lệ`
                : `Đã thêm ${createdCount}/${rows.length} ${label}`,
            total: rows.length,
            validCount: validIndexes.length,
            createdCount,
            results
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

const updateUser = (role) => async (req, res) => {
    const { detailKey, label, codeLabel, editableFields } = ROLES[role];
    try {
        const { id } = req.params;
        const user = await User.findOne({ _id: id, role });
        if (!user) {
            return res.status(404).json({ message: `Không tìm thấy ${label}` });
        }
        editableFields.forEach(field => {
            if (req.body[field] !== undefined) user[field] = req.body[field];
        });
        if (role === 'student' && req.body.code !== undefined) {
            user.schoolYear = schoolYearFromCode(req.body.code);
        }
        await user.save();
        res.status(200).json({
            message: 'Cập nhật thông tin thành công',
            [detailKey]: {
                _id: user._id,
                name: user.name,
                code: user.code,
                email: user.email,
                dob: user.dob,
                gender: user.gender,
                ethnic: user.ethnic,
                school: user.school,
                branch: user.branch,
                className: user.className,
                trainingSystem: user.trainingSystem,
                hometown: user.hometown,
                identificationNumber: user.identificationNumber,
                phone: user.phone
            }
        });
    } catch (error) {
        console.error(error);
        // trùng mã/email
        if (error.code === 11000) {
            return res.status(400).json({ message: `${codeLabel} hoặc email đã tồn tại` });
        }
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// danh sách rút gọn để chọn trong modal (thêm sinh viên vào lớp, chọn giảng viên...)
const getUsersForModal = (role) => async (req, res) => {
    const { listKey } = ROLES[role];
    try {
        const { search = '' } = req.query;

        const query = { role };
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { code: { $regex: search, $options: 'i' } }
            ];
        }

        const users = await User.find(query)
            .select('_id name code email')
            .sort({ code: 1 });

        res.status(200).json({ [listKey]: users });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// chỉ reset được tài khoản đúng role của route
const resetPassword = (role) => async (req, res) => {
    const { label } = ROLES[role];
    try {
        const { id } = req.params;
        const user = await User.findOne({ _id: id, role });
        if (!user) {
            return res.status(404).json({ message: `Không tìm thấy ${label}` });
        }

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(DEFAULT_PASSWORD, salt);
        await user.save();
        res.status(200).json({ message: 'Đã reset mật khẩu về mặc định.' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// chỉ được xóa người dùng chưa có dữ liệu phát sinh; checks = [[truy vấn exists, thông báo]], trả về thông báo đầu tiên bị vướng
const findDeleteBlocker = async (checks) => {
    const results = await Promise.all(checks.map(([query]) => query));
    const index = results.findIndex(Boolean);
    return index === -1 ? null : checks[index][1];
};

// xóa sinh viên: chặn nếu sinh viên đang thuộc lớp học, lớp thi, đồ án hoặc đã có dữ liệu điểm danh
const deleteStudent = async (req, res) => {
    try {
        const { id } = req.params;

        const student = await User.findOne({ _id: id, role: 'student' }, '+faceData');
        if (!student) {
            return res.status(404).json({ message: 'Không tìm thấy sinh viên' });
        }

        const blocker = await findDeleteBlocker([
            [Classes.exists({ students: id }), 'Sinh viên đang thuộc lớp học, không thể xóa'],
            [ExamClasses.exists({ 'rooms.students': id }), 'Sinh viên đang thuộc lớp thi, không thể xóa'],
            [Attendances.exists({ 'records.studentId': id }), 'Sinh viên đã có dữ liệu điểm danh, không thể xóa'],
            [Projects.exists({ 'members.studentId': id }), 'Sinh viên đang thuộc đồ án, không thể xóa']
        ]);
        if (blocker) {
            return res.status(409).json({ message: blocker });
        }

        await student.deleteOne();
        await removeFacePhoto(student.faceData?.photoPath).catch(err => console.error('Lỗi khi xóa ảnh khuôn mặt:', err));
        res.status(200).json({ message: 'Đã xóa sinh viên' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// xóa giảng viên: chặn nếu giảng viên đang phụ trách lớp học, đồ án, coi thi hoặc đã điểm danh
const deleteTeacher = async (req, res) => {
    try {
        const { id } = req.params;

        const teacher = await User.findOne({ _id: id, role: 'teacher' });
        if (!teacher) {
            return res.status(404).json({ message: 'Không tìm thấy giảng viên' });
        }

        const blocker = await findDeleteBlocker([
            [Classes.exists({ teacherId: id }), 'Giảng viên đang phụ trách lớp học, không thể xóa'],
            [ExamClasses.exists({ 'rooms.invigilators': id }), 'Giảng viên đang được phân công coi thi, không thể xóa'],
            [Attendances.exists({ teacherId: id }), 'Giảng viên đã có dữ liệu điểm danh, không thể xóa'],
            [Projects.exists({ teacherId: id }), 'Giảng viên đang phụ trách đồ án, không thể xóa']
        ]);
        if (blocker) {
            return res.status(409).json({ message: blocker });
        }

        await teacher.deleteOne();
        res.status(200).json({ message: 'Đã xóa giảng viên' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// xóa nhân viên: chặn nếu nhân viên đang được phân công coi thi hoặc đã điểm danh lớp thi
const deleteStaff = async (req, res) => {
    try {
        const { id } = req.params;

        const staff = await User.findOne({ _id: id, role: 'staff' });
        if (!staff) {
            return res.status(404).json({ message: 'Không tìm thấy nhân viên' });
        }

        const blocker = await findDeleteBlocker([
            [ExamClasses.exists({ 'rooms.invigilators': id }), 'Nhân viên đang được phân công coi thi, không thể xóa'],
            [Attendances.exists({ teacherId: id }), 'Nhân viên đã có dữ liệu điểm danh, không thể xóa']
        ]);
        if (blocker) {
            return res.status(409).json({ message: blocker });
        }

        await staff.deleteOne();
        res.status(200).json({ message: 'Đã xóa nhân viên' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

// xóa giáo vụ: không có dữ liệu nào phụ thuộc vào tài khoản giáo vụ
const deleteAcademicAffair = async (req, res) => {
    try {
        const result = await User.deleteOne({ _id: req.params.id, role: 'academic_affair' });
        if (result.deletedCount === 0) {
            return res.status(404).json({ message: 'Không tìm thấy giáo vụ' });
        }
        res.status(200).json({ message: 'Đã xóa giáo vụ' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Lỗi server' });
    }
};

module.exports = {
    getAllUsers, getUserDetail, createUser, importUsers, updateUser, getUsersForModal,
    resetPassword, deleteStudent, deleteTeacher, deleteStaff, deleteAcademicAffair
};
