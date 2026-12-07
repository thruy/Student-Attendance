import { useEffect, useState } from 'react';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { PROJECT_SEMESTERS } from '../utils/project';

const EMPTY_FORM = { subjectCode: '', name: '', projectCode: '', semester: '', teacherId: '' };

// thêm (project = null) / sửa thông tin lớp đồ án; teachers: danh sách giảng viên để chọn
// onSave(form) ném lỗi axios nếu thất bại, lỗi hiển thị ngay trong modal
function ProjectFormModal({ show, onHide, project, teachers, onSave }) {
    const isEdit = !!project;
    const [form, setForm] = useState(EMPTY_FORM);
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!show) return;
        setError('');
        setForm(project
            ? {
                subjectCode: project.subjectCode,
                name: project.name,
                projectCode: project.projectCode,
                semester: project.semester,
                teacherId: project.teacher?._id || ''
            }
            : EMPTY_FORM);
    }, [show, project]);

    const setField = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

    const handleSave = async () => {
        if (Object.values(form).some(v => !String(v).trim())) {
            setError('Vui lòng nhập đầy đủ thông tin');
            return;
        }
        try {
            setSaving(true);
            await onSave(form);
        } catch (err) {
            setError(err.response?.data?.message || (isEdit ? 'Lỗi khi cập nhật lớp đồ án' : 'Lỗi khi tạo lớp đồ án'));
        } finally {
            setSaving(false);
        }
    };

    // học kỳ cũ không còn trong danh sách mặc định vẫn hiện được khi sửa
    const semesters = form.semester && !PROJECT_SEMESTERS.includes(form.semester)
        ? [form.semester, ...PROJECT_SEMESTERS]
        : PROJECT_SEMESTERS;

    return (
        <Modal show={show} onHide={onHide} backdrop="static" keyboard={false} centered>
            <Modal.Header closeButton>
                <Modal.Title>{isEdit ? 'Sửa thông tin lớp đồ án' : 'Thêm lớp đồ án mới'}</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {error && <Alert variant="danger">{error}</Alert>}
                <Form>
                    <Form.Group className="mb-3">
                        <Form.Label>Mã học phần</Form.Label>
                        <Form.Control value={form.subjectCode} autoFocus onChange={(e) => setField('subjectCode', e.target.value)} />
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label>Tên học phần đồ án</Form.Label>
                        <Form.Control value={form.name} onChange={(e) => setField('name', e.target.value)} />
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label>Mã lớp đồ án</Form.Label>
                        <Form.Control value={form.projectCode} onChange={(e) => setField('projectCode', e.target.value)} />
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label>Học kỳ</Form.Label>
                        <Form.Select value={form.semester} onChange={(e) => setField('semester', e.target.value)}>
                            <option value=''>Chọn học kỳ</option>
                            {semesters.map(item => <option key={item} value={item}>{item}</option>)}
                        </Form.Select>
                    </Form.Group>
                    <Form.Group className="mb-3">
                        <Form.Label>Giảng viên phụ trách</Form.Label>
                        <Form.Select value={form.teacherId} onChange={(e) => setField('teacherId', e.target.value)}>
                            <option value=''>Chọn giảng viên</option>
                            {teachers.map(t => <option key={t._id} value={t._id}>{t.name} - {t.code}</option>)}
                        </Form.Select>
                    </Form.Group>
                </Form>
            </Modal.Body>

            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide} disabled={saving}>Hủy</Button>
                <Button variant="dark" onClick={handleSave} disabled={saving}>
                    {saving ? 'Đang lưu...' : (isEdit ? 'Lưu' : 'Thêm lớp đồ án')}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ProjectFormModal;
