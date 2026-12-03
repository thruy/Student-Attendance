require('dotenv').config();
const mongoose = require('mongoose');
const Room = require('../src/models/Room');

const ROOMS = [
    { code: 'D9-101', name: 'Phòng 101 nhà D9', capacity: 40, building: 'D9', description: 'Phòng thi lý thuyết', active: true },
    { code: 'D9-102', name: 'Phòng 102 nhà D9', capacity: 40, building: 'D9', active: true },
    { code: 'D9-201', name: 'Phòng 201 nhà D9', capacity: 60, building: 'D9', active: true },
    { code: 'D3-5-301', name: 'Phòng 301 nhà D3-5', capacity: 80, building: 'D3-5', description: 'Giảng đường lớn', active: true },
    { code: 'TC-205', name: 'Phòng 205 Thư viện Tạ Quang Bửu', capacity: 30, building: 'TC', description: 'Phòng máy', active: true },
    { code: 'B1-101', name: 'Phòng 101 nhà B1', capacity: 50, building: 'B1', description: 'Đang sửa chữa', active: false }
];

async function seedRooms() {
    await mongoose.connect(process.env.MONGO_URI);
    // upsert theo mã phòng để chạy lại không bị trùng
    for (const room of ROOMS) {
        await Room.updateOne({ code: room.code }, { $setOnInsert: room }, { upsert: true });
    }
    console.log(`Seeded ${ROOMS.length} rooms.`);
    await mongoose.disconnect();
}

seedRooms();
