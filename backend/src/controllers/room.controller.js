const mongoose = require('mongoose');
const Room = require('../models/Room');
const Classes = require('../models/Classes');
const ExamClasses = require('../models/ExamClasses');
const { hasUnlockedExamInRoom } = require('../utils/exam');

const ROOM_FIELDS = ['code', 'name', 'capacity', 'building', 'description', 'active'];
const DUPLICATE_MESSAGE = 'Mã phòng đã tồn tại';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const pickRoomFields = (body) => Object.fromEntries(ROOM_FIELDS.filter(f => body[f] !== undefined).map(f => [f, body[f]]));

const findRoom = async (id) => (mongoose.isValidObjectId(id) ? Room.findById(id) : null);

// danh sách phòng thi: tìm theo mã/tên, lọc theo trạng thái và tòa nhà, phân trang
const getRooms = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const { search = '', active, building } = req.query;

        const filter = {};
        if (search.trim()) {
            const regex = { $regex: escapeRegex(search.trim()), $options: 'i' };
            filter.$or = [{ code: regex }, { name: regex }];
        }
        if (active === 'true' || active === 'false') filter.active = active === 'true';
        if (building) filter.building = building;

        const [total, rooms, buildings] = await Promise.all([
            Room.countDocuments(filter),
            Room.find(filter).sort({ code: 1 }).skip((page - 1) * limit).limit(limit),
            Room.distinct('building', { building: { $nin: [null, ''] } })
        ]);

        res.status(200).json({
            rooms,
            buildings: buildings.sort(),
            pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }
        });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lấy danh sách phòng thi', error: err.message });
    }
};

// chi tiết phòng + các lớp thi dùng phòng trong kỳ học được chọn
const getRoomDetail = async (req, res) => {
    try {
        const room = await findRoom(req.params.id);
        if (!room) { return res.status(404).json({ message: 'Không tìm thấy phòng thi' }); }

        const semesters = (await Classes.distinct('semester')).sort().reverse();
        const semester = req.query.semester || '';

        let examClasses = [];
        if (semester) {
            const classIds = await Classes.find({ semester }).distinct('_id');
            const exams = await ExamClasses.find({ classId: { $in: classIds }, 'rooms.roomId': room._id })
                .populate('classId', 'classCode name')
                .populate('rooms.invigilators', 'name code');
            examClasses = exams
                .flatMap(exam => exam.rooms
                    .filter(r => String(r.roomId) === String(room._id))
                    .map(r => ({
                        examCode: r.examCode,
                        roomCode: room.code,
                        classCode: exam.classId?.classCode,
                        className: exam.classId?.name,
                        startTime: r.startTime,
                        endTime: r.endTime,
                        invigilators: r.invigilators.map(t => ({ id: t._id, name: t.name, code: t.code }))
                    })))
                .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
        }

        res.status(200).json({ room, semesters, examClasses });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi lấy thông tin phòng thi', error: err.message });
    }
};

const createRoom = async (req, res) => {
    try {
        const data = pickRoomFields(req.body);
        if (await Room.exists({ code: data.code.toUpperCase() })) {
            return res.status(409).json({ message: DUPLICATE_MESSAGE });
        }
        const room = await Room.create(data);
        res.status(201).json({ message: 'Thêm phòng thi thành công', room });
    } catch (err) {
        if (err.code === 11000) { return res.status(409).json({ message: DUPLICATE_MESSAGE }); }
        res.status(500).json({ message: 'Lỗi khi thêm phòng thi', error: err.message });
    }
};

// chỉ được giảm sức chứa / tắt hoạt động khi không còn lớp thi nào dùng phòng mà chưa điểm danh và chưa thi
const updateRoom = async (req, res) => {
    try {
        const room = await findRoom(req.params.id);
        if (!room) { return res.status(404).json({ message: 'Không tìm thấy phòng thi' }); }

        const data = pickRoomFields(req.body);
        if (await Room.exists({ code: data.code.toUpperCase(), _id: { $ne: room._id } })) {
            return res.status(409).json({ message: DUPLICATE_MESSAGE });
        }

        const reducesCapacity = data.capacity < room.capacity;
        const deactivates = room.active && data.active === false;
        if ((reducesCapacity || deactivates) && await hasUnlockedExamInRoom(room._id)) {
            const action = reducesCapacity ? 'giảm sức chứa' : 'tắt hoạt động';
            return res.status(409).json({ message: `Phòng đang có lớp thi chưa diễn ra và chưa điểm danh, không thể ${action}` });
        }

        room.set(data);
        await room.save();
        res.status(200).json({ message: 'Cập nhật phòng thi thành công', room });
    } catch (err) {
        if (err.code === 11000) { return res.status(409).json({ message: DUPLICATE_MESSAGE }); }
        res.status(500).json({ message: 'Lỗi khi cập nhật phòng thi', error: err.message });
    }
};

// phòng đã dùng cho lớp thi thì không được xóa
const deleteRoom = async (req, res) => {
    try {
        const room = await findRoom(req.params.id);
        if (!room) { return res.status(404).json({ message: 'Không tìm thấy phòng thi' }); }

        if (await ExamClasses.exists({ 'rooms.roomId': room._id })) {
            return res.status(409).json({ message: 'Phòng đã được sử dụng cho lớp thi, không thể xóa' });
        }
        await room.deleteOne();
        res.status(200).json({ message: 'Đã xóa phòng thi' });
    } catch (err) {
        res.status(500).json({ message: 'Lỗi khi xóa phòng thi', error: err.message });
    }
};

module.exports = { getRooms, getRoomDetail, createRoom, updateRoom, deleteRoom };
