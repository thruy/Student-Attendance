import { useEffect, useState } from "react";
import { Alert, Button, Form, Modal, Spinner, Table } from "react-bootstrap";
import RoomFormFields from "./RoomFormFields";
import { DEFAULT_SEMESTER, roomServerErrors, toRoomForm, toRoomPayload, validateRoomForm } from "../utils/room";
import { formatDateTime } from "../utils/exam";

// chi tiết + sửa phòng thi, phía dưới là các lớp thi dùng phòng trong kỳ học được chọn
// onSave(id, payload) trả về promise, lỗi từ backend hiện ngay trong modal
function RoomDetailModal({ show, onHide, roomId, service, onSave }) {
    const [form, setForm] = useState(null);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);
    const [semester, setSemester] = useState(DEFAULT_SEMESTER);
    const [semesters, setSemesters] = useState([DEFAULT_SEMESTER]);
    const [examClasses, setExamClasses] = useState([]);
    const [loadingExams, setLoadingExams] = useState(false);

    // mở modal: tải thông tin phòng và lớp thi của kỳ mặc định
    useEffect(() => {
        if (!show || !roomId) return;
        setForm(null);
        setErrors({});
        setMessage('');
        setSemester(DEFAULT_SEMESTER);
        service.getRoomDetail(roomId, DEFAULT_SEMESTER)
            .then(res => {
                setForm(toRoomForm(res.room));
                setSemesters([...new Set([DEFAULT_SEMESTER, ...res.semesters])].sort().reverse());
                setExamClasses(res.examClasses);
            })
            .catch(err => setMessage(err.response?.data?.message || 'Lỗi khi tải thông tin phòng thi'));
    }, [show, roomId, service]);

    const handleSemesterChange = async (value) => {
        setSemester(value);
        try {
            setLoadingExams(true);
            const res = await service.getRoomDetail(roomId, value);
            setExamClasses(res.examClasses);
        } catch (err) {
            setMessage(err.response?.data?.message || 'Lỗi khi tải danh sách lớp thi');
        } finally {
            setLoadingExams(false);
        }
    };

    const handleChange = (name, value) => setForm(prev => ({ ...prev, [name]: value }));

    const handleSave = async () => {
        const formErrors = validateRoomForm(form);
        setErrors(formErrors);
        setMessage('');
        if (Object.keys(formErrors).length) return;
        try {
            setSaving(true);
            await onSave(roomId, toRoomPayload(form));
        } catch (err) {
            const { fields, message } = roomServerErrors(err.response?.data);
            setErrors(fields);
            setMessage(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal show={show} onHide={onHide} backdrop="static" centered size="xl" scrollable>
            <Modal.Header closeButton>
                <Modal.Title>Thông tin phòng thi</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {message && <Alert variant="danger">{message}</Alert>}
                {!form ? (
                    !message && <Spinner animation="border" role="status" />
                ) : (
                    <>
                        <RoomFormFields form={form} errors={errors} onChange={handleChange} />

                        <div className="d-flex align-items-center gap-3 mt-4 mb-2">
                            <h6 className="fw-bold mb-0">Lớp thi sử dụng phòng</h6>
                            <Form.Select size="sm" style={{ width: '140px' }} value={semester} onChange={(e) => handleSemesterChange(e.target.value)}>
                                {semesters.map(s => <option key={s} value={s}>{s}</option>)}
                            </Form.Select>
                            {loadingExams && <Spinner animation="border" size="sm" />}
                        </div>
                        <Table bordered hover responsive size="sm" className="mb-0">
                            <thead>
                                <tr>
                                    <th>Mã lớp thi</th>
                                    <th>Phòng thi</th>
                                    <th>Bắt đầu</th>
                                    <th>Kết thúc</th>
                                    <th>Cán bộ coi thi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {examClasses.map(exam => (
                                    <tr key={exam.examCode}>
                                        <td>{exam.examCode}</td>
                                        <td>{exam.roomCode}</td>
                                        <td>{formatDateTime(exam.startTime)}</td>
                                        <td>{formatDateTime(exam.endTime)}</td>
                                        <td>{exam.invigilators.map(t => t.name).join(', ') || '-'}</td>
                                    </tr>
                                ))}
                                {examClasses.length === 0 && (
                                    <tr><td colSpan={5} className="text-center text-muted">Không có lớp thi nào trong kỳ {semester}</td></tr>
                                )}
                            </tbody>
                        </Table>
                    </>
                )}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide}>Hủy</Button>
                <Button variant="dark" onClick={handleSave} disabled={saving || !form}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default RoomDetailModal;
