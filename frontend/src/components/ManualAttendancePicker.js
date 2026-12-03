import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import AttendanceModal from "./AttendanceModal";
import { toDateKey } from "../hooks/useClassAttendance";

// chọn ngày + mở modal điểm danh thủ công; onSave(date, records) lỗi thì giữ modal mở
// loadStudents(): toàn bộ sinh viên của lớp — bảng có phân trang nhưng lưu điểm danh ghi đè records của cả ngày,
// nên modal phải có đủ sinh viên; lỗi thì trang cha tự hiển thị rồi ném lại
function ManualAttendancePicker({ show, loadStudents, attendances, onSave }) {
    const [selectedDate, setSelectedDate] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [students, setStudents] = useState([]);
    const [initialRecords, setInitialRecords] = useState([]);
    const [opening, setOpening] = useState(false);

    const handleOpen = async () => {
        try {
            setOpening(true);
            const all = await loadStudents();
            const existed = attendances.find(a => toDateKey(a.date) === selectedDate);
            setStudents(all);
            setInitialRecords(existed
                ? existed.records
                : all.map(s => ({ studentId: s.id, status: "yes" })));
            setShowModal(true);
        } catch {
            // trang cha đã hiển thị lỗi
        } finally {
            setOpening(false);
        }
    };

    const handleSave = async (records) => {
        try {
            await onSave(selectedDate, records);
            setShowModal(false);
        } catch {
            // trang cha đã hiển thị lỗi
        }
    };

    return (
        <>
            {show && (
                <div className="d-flex align-items-center gap-3 mt-3">
                    <Form.Control
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="mt-3" style={{ width: '300px' }}
                    />
                    <Button className="mt-3" onClick={handleOpen} disabled={!selectedDate || opening}>
                        {opening ? 'Đang tải...' : 'Bắt đầu'}
                    </Button>
                </div>
            )}
            <AttendanceModal show={showModal} onClose={() => setShowModal(false)} students={students} date={selectedDate} initialRecords={initialRecords} onSave={handleSave} />
        </>
    );
}

export default ManualAttendancePicker;
