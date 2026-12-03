import { useEffect, useState } from "react";
import { Alert, Button, Modal } from "react-bootstrap";
import RoomFormFields from "./RoomFormFields";
import { EMPTY_ROOM_FORM, roomServerErrors, toRoomPayload, validateRoomForm } from "../utils/room";

// onSave(payload) trả về promise, lỗi từ backend (vd trùng mã phòng) hiện ngay trong modal
function RoomAddModal({ show, onHide, onSave }) {
    const [form, setForm] = useState(EMPTY_ROOM_FORM);
    const [errors, setErrors] = useState({});
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!show) return;
        setForm(EMPTY_ROOM_FORM);
        setErrors({});
        setMessage('');
    }, [show]);

    const handleChange = (name, value) => setForm(prev => ({ ...prev, [name]: value }));

    const handleSave = async () => {
        const formErrors = validateRoomForm(form);
        setErrors(formErrors);
        setMessage('');
        if (Object.keys(formErrors).length) return;
        try {
            setSaving(true);
            await onSave(toRoomPayload(form));
        } catch (err) {
            const { fields, message } = roomServerErrors(err.response?.data);
            setErrors(fields);
            setMessage(message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal show={show} onHide={onHide} backdrop="static" centered size="lg">
            <Modal.Header closeButton>
                <Modal.Title>Thêm phòng thi</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {message && <Alert variant="danger">{message}</Alert>}
                <RoomFormFields form={form} errors={errors} onChange={handleChange} />
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide}>Hủy</Button>
                <Button variant="dark" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default RoomAddModal;
