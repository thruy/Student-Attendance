const mongoose = require('mongoose');

const examRoomSchema = new mongoose.Schema({
    examCode: {
        type: String,
        required: true,
        trim: true
    },

    roomId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Room',
        required: true
    },

    startTime: {
        type: Date,
        required: true
    },

    endTime: {
        type: Date,
        required: true
    },

    // cán bộ coi thi, chọn từ danh sách giảng viên
    invigilators: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users'
    }],

    students: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users'
    }]
}, { _id: false });

// mỗi lớp học có đúng 1 đợt thi, các lớp thi nhúng trong rooms[]
const examClassesSchema = new mongoose.Schema({
    classId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Classes',
        required: true,
        unique: true
    },

    rooms: [examRoomSchema],

    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users'
    }
}, {
    timestamps: true
});

// unique multikey chỉ chặn trùng giữa các document, trùng trong cùng rooms[] do validator chặn
// partial để các document có rooms rỗng không đụng nhau
examClassesSchema.index(
    { 'rooms.examCode': 1 },
    { unique: true, partialFilterExpression: { 'rooms.examCode': { $exists: true } } }
);
// sinh viên tra cứu lớp thi của mình
examClassesSchema.index({ 'rooms.students': 1 });
// lịch coi thi của giảng viên, kiểm tra trùng lịch, chi tiết phòng thi
examClassesSchema.index({ 'rooms.invigilators': 1 });
examClassesSchema.index({ 'rooms.roomId': 1 });

module.exports = mongoose.model('ExamClasses', examClassesSchema);
