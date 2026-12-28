const collator = new Intl.Collator('vi');

// "Nguyễn Văn An" -> { given: 'An', family: 'Nguyễn Văn' }
const splitName = (name = '') => {
    const parts = name.trim().split(/\s+/);
    const given = parts.pop() || '';
    return { given, family: parts.join(' ') };
};

// thứ tự abc kiểu Việt Nam: tên -> họ đệm -> MSSV
export const compareVietnameseName = (a, b) => {
    const x = splitName(a.name);
    const y = splitName(b.name);
    return collator.compare(x.given, y.given)
        || collator.compare(x.family, y.family)
        || String(a.code).localeCompare(String(b.code));
};

export const defaultExamCode = (classCode, index) => `${classCode}-${String(index + 1).padStart(2, '0')}`;

// mã mặc định cho lớp thi mới: số thứ tự nhỏ nhất chưa được dùng
export const nextExamCode = (classCode, rows) => {
    const used = new Set(rows.map(r => r.examCode.trim()));
    let index = 0;
    while (used.has(defaultExamCode(classCode, index))) index++;
    return defaultExamCode(classCode, index);
};

// xếp sinh viên theo thứ tự abc, lần lượt từ trên xuống vào các lớp thi chưa khóa, mỗi lớp thi lấy đủ sức chứa phòng đã chọn
// lớp thi đã khóa giữ nguyên; dòng chưa chọn phòng không nhận sinh viên; sinh viên dư ra là chưa xếp lớp thi
// roomMap: roomId -> phòng thi
export const fillRooms = (students, rows, roomMap) => {
    const lockedIds = new Set(rows.filter(r => r.locked).flatMap(r => r.students));
    const queue = students.filter(s => !lockedIds.has(s.id)).sort(compareVietnameseName).map(s => s.id);
    let start = 0;
    return rows.map(r => {
        if (r.locked) return r;
        const ids = queue.slice(start, start + (roomMap[r.roomId]?.capacity || 0));
        start += ids.length;
        return { ...r, students: ids };
    });
};

// kiểm tra trước khi lưu, trả về danh sách lỗi (rỗng = hợp lệ); lớp thi đã khóa chỉ kiểm tra mã
export const validateExamDraft = (rows, unassignedCount, roomMap) => {
    const errors = [];
    const codes = rows.map(r => r.examCode.trim());
    rows.forEach((r, i) => {
        const label = `Lớp thi ${i + 1}`;
        if (!codes[i]) errors.push(`${label}: mã lớp thi không được để trống`);
        else if (codes.indexOf(codes[i]) !== i) errors.push(`${label}: mã lớp thi ${codes[i]} bị trùng`);
        if (r.locked) return;

        const room = roomMap[r.roomId];
        if (!room) errors.push(`${label}: chưa chọn phòng thi`);
        if (!r.startTime || !r.endTime) {
            errors.push(`${label}: chưa nhập thời gian bắt đầu và kết thúc`);
        } else if (new Date(r.startTime) >= new Date(r.endTime)) {
            errors.push(`${label}: thời gian bắt đầu phải trước thời gian kết thúc`);
        }
        if (r.students.length === 0) {
            errors.push(`${label}: lớp thi chưa có sinh viên`);
        } else if (room && r.students.length > room.capacity) {
            errors.push(`${label}: số sinh viên (${r.students.length}) vượt quá sức chứa phòng ${room.code} (${room.capacity})`);
        }
    });
    if (unassignedCount > 0) {
        errors.push(`Còn ${unassignedCount} sinh viên chưa được xếp lớp thi, cần thêm phòng thi hoặc chuyển sinh viên`);
    }
    return errors;
};

const pad = (n) => String(n).padStart(2, '0');

// ISO -> giá trị cho <input type="datetime-local"> theo giờ máy người dùng
export const toDateTimeLocal = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// giá trị datetime-local -> ISO gửi lên backend, để trống thì backend báo lỗi
export const fromDateTimeLocal = (value) => (value ? new Date(value).toISOString() : '');

export const formatDateTime = (iso) => new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
});

export const formatTime = (iso) => new Date(iso).toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit'
});

// trạng thái điểm danh lớp thi (backend utils/exam.js#attendanceStatusOf) -> nhãn + màu Badge
export const ATTENDANCE_STATUS = {
    none: { label: 'Chưa điểm danh', bg: 'secondary' },
    open: { label: 'Đang điểm danh', bg: 'warning' },
    reopened: { label: 'Đã mở chốt', bg: 'info' },
    finalized: { label: 'Đã chốt', bg: 'success' }
};

// độ dài tối đa lý do mở chốt, giống backend examAttendance.controller.js
export const MAX_UNFINALIZE_REASON = 500;

// lỗi trả về từ backend: { message } hoặc { errors: [{ field: 'rooms[0].room', message }] }
export const formatExamErrors = (data) => {
    if (data?.errors) {
        return data.errors.map(e => {
            const match = /^rooms\[(\d+)\]/.exec(e.field || '');
            return match ? `Lớp thi ${Number(match[1]) + 1}: ${e.message}` : e.message;
        });
    }
    return [data?.message || 'Lỗi khi lưu danh sách lớp thi'];
};
