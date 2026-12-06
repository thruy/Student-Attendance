const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/Users');

const register = async (req, res) => {
    try {
        const { name, gender, dob, email, password } = req.body;
        const match = email.match(/(\d{2})(\d{4})@sis\.hust\.edu\.vn$/);
        const yearStr = match[1];
        const number = match[2];
        const studentCode = `20${yearStr}${number}`;
        const year = Number(yearStr) + 45;

        // code và email là duy nhất trên mọi role (unique index), MSSV có thể trùng mã của giảng viên/nhân viên đã có
        const existingUser = await User.findOne({ $or: [{ email }, { code: studentCode }] });
        if (existingUser) {
            return res.status(400).json({ message: "Người dùng đã tồn tại" });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const newUser = await User.create({ name, gender, dob, email, password: hashedPassword, code: studentCode, role: "student", schoolYear: year });
        res.status(201).json({ message: 'Đăng kí người dùng thành công', userId: newUser._id });
    } catch (error) {
        // trùng do người khác vừa đăng ký cùng lúc
        if (error.code === 11000) {
            return res.status(400).json({ message: "Người dùng đã tồn tại" });
        }
        res.status(500).json({ message: 'Lỗi server!', error: error.message });
    }
}

const login = async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ message: 'Email hoặc mật khẩu không đúng, vui lòng thử lại' });
        }
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Email hoặc mật khẩu không đúng, vui lòng thử lại' });
        }
        const token = jwt.sign({ userId: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES });
        res.cookie('token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', maxAge: 7 * 24 * 3600 * 1000 });
        res.status(200).json({
            message: 'Đăng nhập thành công',
            user: {
                _id: user._id,
                name: user.name,
                email: user.email,
                code: user.code,
                role: user.role
            }
        });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server!', error: error.message });
    }
}

const verify = async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select('name code role');
        if (!user) {
            return res.status(404).json({ message: 'Không tìm thấy người dùng' });
        }
        res.status(200).json({ message: 'Đã xác thực', user });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi Server!', error: error.message });
    }
}

const logout = (req, res) => {
    res.clearCookie('token', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === "production", path: '/' });
    return res.status(200).json({ message: "Đăng xuất thành công" });
}

const getInfo = async (req, res) => {
    try {
        const user = await User.findById(req.user.userId).select('-password');
        if (!user) {
            return res.status(404).json({ message: 'Không tìm thấy người dùng!' });
        }
        res.status(200).json({ user });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi Server!', error: error.message });
    }
}

const updateInfo = async (req, res) => {
    try {
        const { gender, ethnic, school, branch, className, trainingSystem, hometown, identificationNumber, phone } = req.body;
        const user = await User.findByIdAndUpdate(
            req.user.userId,
            { gender, ethnic, school, branch, className, trainingSystem, hometown, identificationNumber, phone },
            { new: true }
        ).select("-password");
        res.status(200).json({ message: 'Cập nhật thông tin thành công', user });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi cập nhật dữ liệu!', error: error.message });
    }
}

const changePassword = async (req, res) => {
    try {
        const { oldPassword, newPassword, confirmPassword } = req.body;
        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ message: 'Người dùng không tồn tại' });
        }

        const isMatch = await bcrypt.compare(oldPassword, user.password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Mật khẩu cũ không đúng' });
        }
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);
        user.password = hashedPassword;
        await user.save();
        res.status(200).json({ message: 'Đổi mật khẩu thành công' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

module.exports = { register, login, verify, logout, getInfo, updateInfo, changePassword };