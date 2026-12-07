import { useEffect, useState } from 'react';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { MAX_REPORT_MB, validateReportFile } from '../utils/project';

// nộp báo cáo PDF (sinh viên tự nộp hoặc admin/giảng viên nộp thay)
// description: dòng mô tả (đồ án / sinh viên); onUpload(file) ném lỗi axios nếu thất bại
function ReportUploadModal({ show, onHide, description, hasReport, onUpload }) {
    const [file, setFile] = useState(null);
    const [error, setError] = useState('');
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        if (show) {
            setFile(null);
            setError('');
        }
    }, [show]);

    const handleUpload = async () => {
        const message = validateReportFile(file);
        if (message) { setError(message); return; }
        try {
            setUploading(true);
            await onUpload(file);
        } catch (err) {
            setError(err.response?.data?.message || 'Nộp báo cáo thất bại');
        } finally {
            setUploading(false);
        }
    };

    return (
        <Modal show={show} onHide={uploading ? undefined : onHide} backdrop="static" keyboard={false} centered>
            <Modal.Header closeButton={!uploading}>
                <Modal.Title>{hasReport ? 'Nộp lại báo cáo' : 'Nộp báo cáo'}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {description && <p className="mb-3">{description}</p>}
                {hasReport && <Alert variant="warning">Báo cáo đã nộp trước đó sẽ được thay bằng file mới.</Alert>}
                {error && <Alert variant="danger">{error}</Alert>}
                <Form.Group>
                    <Form.Label>File báo cáo (PDF, tối đa {MAX_REPORT_MB}MB)</Form.Label>
                    <Form.Control
                        type="file"
                        accept="application/pdf,.pdf"
                        disabled={uploading}
                        onChange={(e) => { setFile(e.target.files[0] || null); setError(''); }}
                    />
                </Form.Group>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide} disabled={uploading}>Hủy</Button>
                <Button variant="dark" onClick={handleUpload} disabled={uploading || !file}>
                    {uploading ? 'Đang tải lên...' : 'Nộp báo cáo'}
                </Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ReportUploadModal;
