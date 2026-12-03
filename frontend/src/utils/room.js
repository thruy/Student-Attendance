// kỳ học mặc định khi xem các lớp thi dùng phòng
export const DEFAULT_SEMESTER = '20251';

// form phòng thi giữ giá trị dạng chuỗi; active: '' (chưa chọn) | 'true' | 'false'
export const EMPTY_ROOM_FORM = { code: '', name: '', capacity: '', building: '', description: '', active: '' };

export const toRoomForm = (room) => ({
    code: room.code,
    name: room.name,
    capacity: String(room.capacity),
    building: room.building || '',
    description: room.description || '',
    active: String(room.active)
});

export const toRoomPayload = (form) => ({
    code: form.code.trim(),
    name: form.name.trim(),
    capacity: Number(form.capacity),
    building: form.building.trim(),
    description: form.description.trim(),
    active: form.active === 'true'
});

// cùng quy tắc với backend (roomValidate), trả về { field: message }
export const validateRoomForm = (form) => {
    const errors = {};
    if (!form.code.trim()) errors.code = 'Mã phòng không được để trống';
    if (!form.name.trim()) errors.name = 'Tên phòng không được để trống';
    if (!String(form.capacity).trim()) errors.capacity = 'Sức chứa không được để trống';
    else if (!/^\d+$/.test(String(form.capacity).trim()) || Number(form.capacity) < 1) errors.capacity = 'Sức chứa phải là số nguyên lớn hơn 0';
    if (form.building.trim().length > 32) errors.building = 'Tòa nhà tối đa 32 kí tự';
    if (form.description.trim().length > 256) errors.description = 'Mô tả tối đa 256 kí tự';
    if (form.active === '') errors.active = 'Chưa chọn trạng thái';
    return errors;
};

// lỗi validate từ backend: { errors: [{ field, message }] } hoặc { message }
export const roomServerErrors = (data) => ({
    fields: Object.fromEntries((data?.errors || []).map(e => [e.field, e.message])),
    message: data?.errors ? '' : (data?.message || 'Lỗi khi lưu phòng thi')
});
