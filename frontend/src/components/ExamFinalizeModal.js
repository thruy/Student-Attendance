import { useState } from "react";
import { Alert, Button, Form, Modal, Spinner } from "react-bootstrap";
import { MAX_UNFINALIZE_REASON } from "../utils/exam";

// xác nhận chốt điểm danh lớp thi (kèm tóm tắt kết quả) hoặc mở chốt (chỉ admin, bắt buộc lý do)
// mode: 'finalize' | 'unfinalize' | null (đóng); summary: { present, absent, pending }
// onConfirm(reason) ném lỗi axios nếu thất bại, lỗi hiển thị ngay trong modal
function ExamFinalizeModal({ mode, summary, onClose, onConfirm }) {
    const [reason, setReason] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const isFinalize = mode === 'finalize';
    const trimmed = reason.trim();

    const handleClose = () => {
        setReason('');
        setError('');
        onClose();
    };

    const handleConfirm = async () => {
        if (!isFinalize && !trimmed) {
            setError('Vui lòng nhập lý do mở chốt');
            return;
        }
        setSubmitting(true);
        setError('');
        try {
            await onConfirm(isFinalize ? undefined : trimmed);
            setReason('');
        } catch (err) {
            setError(err.response?.data?.message || (isFinalize ? 'Lỗi khi chốt điểm danh' : 'Lỗi khi mở chốt điểm danh'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal show={!!mode} onHide={handleClose} centered>
            <Modal.Header closeButton>
                <Modal.Title>{isFinalize ? 'Chốt điểm danh lớp thi' : 'Mở chốt điểm danh lớp thi'}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {isFinalize ? (
                    <>
                        <ul className="mb-3">
                            <li>Có mặt: <strong>{summary.present}</strong> sinh viên</li>
                            <li>Vắng: <strong>{summary.absent}</strong> sinh viên</li>
                            <li>Chưa điểm danh: <strong>{summary.pending}</strong> sinh viên</li>
                        </ul>
                        {summary.pending > 0 && (
                            <Alert variant="warning" className="py-2">
                                {summary.pending} sinh viên chưa điểm danh sẽ được ghi là <strong>vắng</strong>.
                            </Alert>
                        )}
                        <div>Sau khi chốt, kết quả điểm danh không thể thay đổi; chỉ admin mới mở chốt được.</div>
                    </>
                ) : (
                    <>
                        <div className="mb-2">
                            Mở chốt để sửa kết quả điểm danh. Lý do được lưu vào lịch sử chốt để hậu kiểm.
                            Sửa xong cần chốt lại.
                        </div>
                        <Form.Group>
                            <Form.Label>Lý do mở chốt</Form.Label>
                            <Form.Control
                                as="textarea" rows={3} value={reason} maxLength={MAX_UNFINALIZE_REASON}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="Ví dụ: cán bộ coi thi điểm danh nhầm sinh viên ..."
                            />
                            <Form.Text muted>{reason.length}/{MAX_UNFINALIZE_REASON}</Form.Text>
                        </Form.Group>
                    </>
                )}
                {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-dark" onClick={handleClose} disabled={submitting}>Hủy</Button>
                <Button variant={isFinalize ? 'success' : 'warning'} onClick={handleConfirm} disabled={submitting || (!isFinalize && !trimmed)}>
                    {submitting && <Spinner animation="border" size="sm" className="me-2" />}
                    {isFinalize ? 'Chốt điểm danh' : 'Mở chốt'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ExamFinalizeModal;
