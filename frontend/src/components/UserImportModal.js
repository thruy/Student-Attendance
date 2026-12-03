import { useState } from 'react';
import { Modal, Button, Form, Table, Alert, Spinner, Badge } from 'react-bootstrap';
import { Download, ExclamationTriangle } from 'react-bootstrap-icons';
import { getProfileLabels } from '../utils/profileLabels';
import {
    IMPORT_FIELDS, MAX_IMPORT_ROWS, importHeaders, parseImportFile,
    downloadImportTemplate, downloadErrorRows, formatDob
} from '../utils/userExcel';

// bỏ số dòng Excel trước khi gửi lên backend
const toPayload = (rows) => rows.map(({ rowNumber, ...fields }) => fields);
const hasErrors = (item) => Object.keys(item.errors).length > 0;

// nhập sinh viên / giảng viên từ Excel (admin, giáo vụ): chọn file -> backend kiểm tra (dryRun) -> nhập các dòng hợp lệ
// importRows(rows, dryRun): service.importStudents / importTeachers; onImported: tải lại danh sách sau khi thêm
function UserImportModal({ show, onHide, role, importRows, onImported }) {
    const { title } = getProfileLabels(role);
    const headers = importHeaders(role);
    const [rows, setRows] = useState([]);
    // phản hồi backend: { total, validCount, createdCount, results[i] = { errors, created } }
    const [result, setResult] = useState(null);
    const [imported, setImported] = useState(false);
    const [onlyErrors, setOnlyErrors] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    // đổi key để xóa file đang chọn trong input
    const [inputKey, setInputKey] = useState(0);

    const reset = () => {
        setRows([]);
        setResult(null);
        setImported(false);
        setOnlyErrors(false);
        setError('');
        setInputKey(k => k + 1);
    };

    const handleFileChange = async (e) => {
        const file = e.target.files[0];
        setRows([]);
        setResult(null);
        setImported(false);
        setError('');
        if (!file) return;
        setLoading(true);
        try {
            const parsed = await parseImportFile(file);
            const data = await importRows(toPayload(parsed), true);
            setRows(parsed);
            setResult(data);
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Lỗi khi đọc file');
        } finally {
            setLoading(false);
        }
    };

    // backend kiểm tra lại toàn bộ, chỉ thêm các dòng hợp lệ
    const handleImport = async () => {
        setLoading(true);
        setError('');
        try {
            const data = await importRows(toPayload(rows), false);
            setResult(data);
            setImported(true);
            onImported();
        } catch (err) {
            setError(err.response?.data?.message || `Lỗi khi nhập ${title}`);
        } finally {
            setLoading(false);
        }
    };

    const items = result ? rows.map((row, i) => ({ ...row, ...result.results[i] })) : [];
    const errorItems = items.filter(hasErrors);
    const shownItems = onlyErrors ? errorItems : items;

    const handleDownloadErrors = () => downloadErrorRows(role, errorItems.map(item => ({
        ...item, error: Object.values(item.errors).join('; ')
    }))).catch(() => setError('Lỗi khi tạo file'));

    return (
        <Modal show={show} onHide={() => !loading && onHide()} onExited={reset} size="xl" backdrop="static" keyboard={false} centered>
            <Modal.Header closeButton>
                <Modal.Title>Nhập {title} từ Excel</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
                    <Form.Control
                        key={inputKey}
                        type="file"
                        accept=".xlsx"
                        onChange={handleFileChange}
                        disabled={loading}
                        style={{ maxWidth: 420 }}
                    />
                    <Button variant="outline-primary" onClick={() => downloadImportTemplate(role).catch(() => setError('Lỗi khi tạo file mẫu'))}>
                        <Download className="me-2" />Tải file mẫu
                    </Button>
                </div>
                <Form.Text muted>
                    File .xlsx theo mẫu, tối đa {MAX_IMPORT_ROWS} dòng. Mật khẩu mặc định là 123456.
                    Dòng sai định dạng, trùng trong file hoặc đã tồn tại sẽ bị bỏ qua.
                </Form.Text>

                {loading && (
                    <div className="mt-3">
                        <Spinner animation="border" size="sm" className="me-2" />
                        {result ? 'Đang nhập dữ liệu...' : 'Đang kiểm tra file...'}
                    </div>
                )}

                {error && <Alert variant="danger" className="mt-3 mb-0">{error}</Alert>}

                {result && (
                    <>
                        <Alert variant={errorItems.length ? 'warning' : 'success'} className="mt-3 mb-2">
                            {imported
                                ? <>Đã thêm <b>{result.createdCount}</b> {title}.</>
                                : <><b>{result.validCount}/{result.total}</b> dòng hợp lệ.</>}
                            {errorItems.length > 0 && (
                                <> {errorItems.length} dòng lỗi {imported ? 'đã' : 'sẽ'} bị bỏ qua.</>
                            )}
                        </Alert>

                        <div className="d-flex align-items-center justify-content-between mb-2">
                            <Form.Check
                                type="switch"
                                id="import-only-errors"
                                label="Chỉ hiện dòng lỗi"
                                checked={onlyErrors}
                                onChange={(e) => setOnlyErrors(e.target.checked)}
                                disabled={errorItems.length === 0}
                            />
                            {errorItems.length > 0 && (
                                <Button variant="outline-danger" size="sm" onClick={handleDownloadErrors}>
                                    <ExclamationTriangle className="me-2" />Tải các dòng lỗi
                                </Button>
                            )}
                        </div>

                        <div style={{ maxHeight: '55vh', overflowY: 'auto' }}>
                            <Table bordered size="sm" className="mb-0">
                                <thead className="sticky-top">
                                    <tr>
                                        <th>Dòng</th>
                                        {IMPORT_FIELDS.map(field => <th key={field}>{headers[field]}</th>)}
                                        <th>Trạng thái</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {shownItems.map(item => (
                                        <tr key={item.rowNumber}>
                                            <td className="text-center">{item.rowNumber}</td>
                                            {IMPORT_FIELDS.map(field => (
                                                <td key={field} className={item.errors[field] ? 'table-danger' : ''}>
                                                    {field === 'dob' ? formatDob(item.dob) : item[field]}
                                                </td>
                                            ))}
                                            <td>
                                                {hasErrors(item)
                                                    ? <span className="text-danger small">{Object.values(item.errors).join('; ')}</span>
                                                    : <Badge bg="success">{item.created ? 'Đã thêm' : 'Hợp lệ'}</Badge>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    </>
                )}
            </Modal.Body>

            <Modal.Footer>
                {imported ? (
                    <>
                        <Button variant="outline-primary" onClick={reset}>Nhập file khác</Button>
                        <Button variant="secondary" onClick={onHide}>Đóng</Button>
                    </>
                ) : (
                    <>
                        <Button variant="danger" onClick={onHide} disabled={loading}>Hủy</Button>
                        <Button variant="success" onClick={handleImport} disabled={loading || !result?.validCount}>
                            Nhập {result?.validCount || 0} {title}
                        </Button>
                    </>
                )}
            </Modal.Footer>
        </Modal>
    );
}

export default UserImportModal;
