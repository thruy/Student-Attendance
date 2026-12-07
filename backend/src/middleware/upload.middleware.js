const multer = require('multer');

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_REPORT_MB = 30; // khớp MAX_REPORT_MB ở frontend (utils/project.js)
const MAX_REPORT_BYTES = MAX_REPORT_MB * 1024 * 1024;

// frontend luôn chuyển ảnh sang JPEG (canvas) trước khi gửi, kiểm tra cả chữ ký file chứ không chỉ mimetype
const isJpeg = (buffer) => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

// file PDF luôn bắt đầu bằng "%PDF-"
const isPdf = (buffer) => buffer.length > 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PHOTO_BYTES, files: 1 }
}).single('photo');

const reportMulter = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_REPORT_BYTES, files: 1 }
}).single('file');

// nhận 1 ảnh JPEG ở field "photo", lưu trong bộ nhớ (req.file.buffer)
const photoUpload = (req, res, next) => {
    upload(req, res, (err) => {
        if (err) {
            const message = err.code === 'LIMIT_FILE_SIZE' ? 'Ảnh không được vượt quá 5MB' : 'Tải ảnh lên thất bại';
            return res.status(400).json({ message });
        }
        if (!req.file) { return res.status(400).json({ message: 'Thiếu ảnh' }); }
        if (!isJpeg(req.file.buffer)) { return res.status(400).json({ message: 'Ảnh phải ở định dạng JPEG' }); }
        next();
    });
};

// nhận 1 file báo cáo PDF ở field "file", lưu trong bộ nhớ (req.file.buffer)
// multer đọc tên file theo latin1, đổi lại sang UTF-8 để giữ đúng tên tiếng Việt
const reportUpload = (req, res, next) => {
    reportMulter(req, res, (err) => {
        if (err) {
            const message = err.code === 'LIMIT_FILE_SIZE' ? `File báo cáo không được vượt quá ${MAX_REPORT_MB}MB` : 'Tải file báo cáo lên thất bại';
            return res.status(400).json({ message });
        }
        if (!req.file) { return res.status(400).json({ message: 'Thiếu file báo cáo' }); }
        if (!isPdf(req.file.buffer)) { return res.status(400).json({ message: 'Báo cáo phải ở định dạng PDF' }); }
        req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
        next();
    });
};

module.exports = { photoUpload, reportUpload };
