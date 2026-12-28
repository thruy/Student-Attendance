const mongoose = require('mongoose');

const attendancesSchema = new mongoose.Schema({
    classId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Classes',
        required: true
    },

    // null = buổi học của lớp, có giá trị = phiên điểm danh của lớp thi (phòng thi) có mã tương ứng
    examCode: {
        type: String,
        default: null
    },

    // người điểm danh gần nhất; phiên thi do hệ thống tự chốt khi chưa ai điểm danh thì không có
    teacherId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users',
        required: function () { return this.examCode == null; }
    },

    date: {
        type: Date,
        required: true
    },

    type: {
        type: String,
        enum: ['manual', 'qr', 'face'],
        required: true
    },

    qrToken: {
        type: String,
        index: true
    },

    createAt: {
        type: Date,
        default: Date.now
    },

    expiresAt: {
        type: Date
    },

    // phiên QR đang hoạt động khi: có qrToken, endedAt = null và expiresAt > hiện tại
    endedAt: {
        type: Date,
        default: null
    },

    // vị trí giảng viên lúc mở phiên QR, không có thì bỏ qua kiểm tra vị trí
    location: {
        lat: { type: Number },
        lng: { type: Number },
        accuracy: { type: Number }
    },

    radius: {
        type: Number
    },

    // ===== chốt điểm danh (chỉ phiên thi) =====
    // đã chốt thì không sửa / xóa được; null = chưa chốt (hết ngày thi mà admin chưa mở chốt thì vẫn coi là đã chốt)
    finalizedAt: {
        type: Date,
        default: null
    },

    // null kèm finalizedAt = hệ thống tự chốt khi hết ngày thi
    finalizedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users',
        default: null
    },

    // lần admin mở chốt gần nhất; mở sau ngày thi thì không bị tự chốt lại cho tới khi chốt lại
    reopenedAt: {
        type: Date,
        default: null
    },

    // lịch sử chốt / mở chốt để hậu kiểm, chỉ thêm vào
    finalizeHistory: [{
        _id: false,
        action: {
            type: String,
            enum: ['finalize', 'unfinalize'],
            required: true
        },
        // null = hệ thống tự chốt
        by: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Users',
            default: null
        },
        at: {
            type: Date,
            required: true
        },
        // lý do mở chốt
        reason: {
            type: String
        }
    }],

    records: [{
        studentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Users',
            required: true
        },
        status: {
            type: String,
            enum: ['yes', 'no', null],
            default: null
        },
        method: {
            type: String,
            enum: ['manual', 'qr', 'face']
        },
        checkInTime: {
            type: Date
        },
        location: {
            lat: { type: Number },
            lng: { type: Number },
            accuracy: { type: Number }
        },
        // method 'qr': khoảng cách tới giảng viên (mét); method 'face': khoảng cách cosine tới ảnh đăng ký
        distance: {
            type: Number
        }
    }]
}, {
    timestamps: true
});

// mỗi lớp thi có đúng một phiên điểm danh
attendancesSchema.index(
    { classId: 1, examCode: 1 },
    { unique: true, partialFilterExpression: { examCode: { $type: 'string' } } }
);

module.exports = mongoose.model('Attendances', attendancesSchema);
