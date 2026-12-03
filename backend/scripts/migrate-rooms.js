// chuyển ExamClasses.rooms[].room (chuỗi tự do) sang rooms[].roomId tham chiếu model Room, bỏ maxPerRoom
// chạy khi backend đã tắt, nên mongodump trước: node scripts/migrate-rooms.js [--dry-run]
// chạy lại nhiều lần không sai dữ liệu: phòng upsert theo mã, lớp thi đã có roomId thì giữ nguyên
require('dotenv').config();
const mongoose = require('mongoose');
const Room = require('../src/models/Room');
const ExamClasses = require('../src/models/ExamClasses');

const DRY_RUN = process.argv.includes('--dry-run');
const normalizeCode = (value) => String(value ?? '').trim().toUpperCase();
const overlaps = (a, b) => a.startTime < b.endTime && b.startTime < a.endTime;
const shared = (a = [], b = []) => {
    const set = new Set(a.map(String));
    return b.map(String).filter(id => set.has(id));
};

async function migrate() {
    await mongoose.connect(process.env.MONGO_URI);
    const collection = mongoose.connection.collection(ExamClasses.collection.collectionName);
    console.log(DRY_RUN ? '== DRY RUN, không ghi dữ liệu ==' : '== MIGRATE ==');

    const docs = await collection.find({
        $or: [{ 'rooms.room': { $exists: true } }, { maxPerRoom: { $exists: true } }]
    }).toArray();
    console.log(`Số document ExamClasses cần chuyển: ${docs.length}`);

    // 1. gom các chuỗi phòng cũ thành phòng thi, sức chứa đủ cho dữ liệu hiện có
    const roomStats = new Map();
    for (const doc of docs) {
        for (const r of doc.rooms || []) {
            if (r.roomId) continue;
            const code = normalizeCode(r.room);
            if (!code) {
                console.warn(`  ! Lớp thi ${r.examCode} (classId ${doc.classId}) không có tên phòng`);
                continue;
            }
            const stat = roomStats.get(code) || { name: String(r.room).trim(), capacity: 1 };
            stat.capacity = Math.max(stat.capacity, doc.maxPerRoom || 0, r.students?.length || 0);
            roomStats.set(code, stat);
        }
    }
    console.log(`Phòng thi tìm thấy: ${roomStats.size}`);
    for (const [code, stat] of roomStats) {
        const building = code.includes('-') ? code.split('-')[0].slice(0, 32) : undefined;
        console.log(`  - ${code}: "${stat.name}", sức chứa ${stat.capacity}${building ? `, tòa ${building}` : ''}`);
        if (!DRY_RUN) {
            await Room.updateOne(
                { code },
                {
                    $setOnInsert: {
                        code, name: stat.name, capacity: stat.capacity, building,
                        description: 'Tạo tự động khi migrate', active: true
                    }
                },
                { upsert: true }
            );
        }
    }

    const roomDocs = await Room.find({ code: { $in: [...roomStats.keys()] } });
    const roomIdByCode = new Map(roomDocs.map(room => [room.code, room._id]));
    for (const room of roomDocs) {
        const need = roomStats.get(room.code).capacity;
        if (room.capacity < need) console.warn(`  ! Phòng ${room.code} đã có sẵn với sức chứa ${room.capacity} < ${need}`);
    }

    // 2. gán roomId cho từng lớp thi, bỏ room và maxPerRoom
    for (const doc of docs) {
        const rooms = (doc.rooms || []).map(({ room, ...rest }) => (
            rest.roomId ? rest : { ...rest, roomId: roomIdByCode.get(normalizeCode(room)) }
        ));
        if (!DRY_RUN) {
            await collection.updateOne({ _id: doc._id }, { $set: { rooms }, $unset: { maxPerRoom: '' } });
        }
    }

    // 3. báo cáo dữ liệu vi phạm quy tắc mới (không tự sửa)
    const all = await collection.find({}).toArray();
    const flat = all.flatMap(doc => (doc.rooms || []).map(r => ({
        ...r,
        classId: String(doc.classId),
        roomKey: r.roomId ? String(r.roomId) : `code:${normalizeCode(r.room)}`
    })));

    const byCode = new Map();
    for (const r of flat) {
        if (!byCode.has(r.examCode)) byCode.set(r.examCode, new Set());
        byCode.get(r.examCode).add(r.classId);
    }
    const duplicatedCodes = [...byCode].filter(([, classIds]) => classIds.size > 1).map(([code]) => code);
    console.log(duplicatedCodes.length
        ? `! Mã lớp thi trùng giữa các lớp (cần đổi tay, nhớ đổi cả Attendances.examCode): ${duplicatedCodes.join(', ')}`
        : 'Không có mã lớp thi trùng giữa các lớp');

    let conflictCount = 0;
    for (let i = 0; i < flat.length; i++) {
        for (let j = i + 1; j < flat.length; j++) {
            const a = flat[i];
            const b = flat[j];
            if (!overlaps(a, b)) continue;
            const reasons = [];
            if (a.roomKey === b.roomKey) reasons.push('cùng phòng');
            if (shared(a.invigilators, b.invigilators).length) reasons.push('cùng cán bộ coi thi');
            if (shared(a.students, b.students).length) reasons.push('cùng sinh viên');
            if (reasons.length) {
                conflictCount++;
                console.warn(`  ! ${a.examCode} và ${b.examCode} trùng lịch: ${reasons.join(', ')}`);
            }
        }
    }
    console.log(conflictCount ? `! ${conflictCount} cặp lớp thi trùng lịch, lớp liên quan sẽ không lưu lại được tới khi sửa` : 'Không có lớp thi trùng lịch');

    // 4. index và kiểm tra
    if (!DRY_RUN) {
        await Room.createIndexes();
        try {
            await ExamClasses.createIndexes();
        } catch (err) {
            console.error(`! Không tạo được index ExamClasses (thường do trùng examCode): ${err.message}`);
        }
        const missing = await collection.countDocuments({ rooms: { $elemMatch: { roomId: { $exists: false } } } });
        console.log(missing ? `! Còn ${missing} document có lớp thi chưa có roomId` : 'Mọi lớp thi đều đã có roomId');
    }

    await mongoose.disconnect();
}

migrate().catch(async (err) => {
    console.error(err);
    await mongoose.disconnect();
    process.exit(1);
});
