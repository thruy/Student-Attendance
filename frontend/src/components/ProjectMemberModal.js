import { useEffect, useState } from 'react';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { formatScore, parseScoreInput } from '../utils/project';

// giao đề tài + chấm điểm / nhận xét cho một sinh viên trong lớp đồ án
// onSave({ title, score, comment }) ném lỗi axios nếu thất bại
function ProjectMemberModal({ show, onHide, member, onSave }) {
    const [form, setForm] = useState({ title: '', score: '', comment: '' });
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!show || !member) return;
        setError('');
        setForm({ title: member.title || '', score: formatScore(member.score), comment: member.comment || '' });
    }, [show, member]);

    const setField = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

    const handleSave = async () => {
        const score = parseScoreInput(form.score);
        if (score.error) { setError(score.error); return; }
        try {
            setSaving(true);
            await onSave({ title: form.title.trim() || null, score: score.value, comment: form.comment.trim() || null });
        } catch (err) {
            setError(err.response?.data?.message || 'Lỗi khi lưu thông tin sinh viên');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal show={show} onHide={onHide} backdrop="static" keyboard={false} centered>
            <Modal.Header closeButton>
                <Modal.Title>Đề tài và điểm</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {member && (
                    <p className="mb-3">
                        Sinh viên: <strong>{member.student?.name}</strong> ({member.student?.code})
                    </p>
                )}
                {error && <Alert variant="danger">{error}</Alert>}
                <Form>
                    <Form.Group className="mb-3">
                        <Form.Label>Đề tài</Form.Label>
                        <Form.Control as="textarea" rows={2} value={form.title} maxLength={300}
                            onChange={(e) => setField('title', e.target.value)} />
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label>Điểm (0 - 10, bỏ trống nếu chưa chấm)</Form.Label>
                        <Form.Control value={form.score} inputMode="decimal" style={{ maxWidth: '120px' }}
                            onChange={(e) => setField('score', e.target.value)} />
                    </Form.Group>
                    <Form.Group>
                        <Form.Label>Nhận xét</Form.Label>
                        <Form.Control as="textarea" rows={3} value={form.comment} maxLength={2000}
                            onChange={(e) => setField('comment', e.target.value)} />
                    </Form.Group>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide} disabled={saving}>Hủy</Button>
                <Button variant="dark" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ProjectMemberModal;
