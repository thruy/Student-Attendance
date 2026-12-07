import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Container, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { Trash3 } from 'react-bootstrap-icons';
import useManageService from '../hooks/useManageService';
import InfoRow from './InfoRow';
import TablePagination, { DEFAULT_PAGE_SIZE } from './TablePagination';
import '../pages/timetable.css';

// admin / giáo vụ quản lý danh sách sinh viên của một lớp đồ án; đóng modal thì trang cha tự tải lại số liệu
// lớp đã có đề tài / báo cáo / điểm của bất kỳ sinh viên nào thì chỉ xem, không thêm / xóa sinh viên được
// tải cả lớp (cần đủ danh sách để ẩn sinh viên đã có khỏi kết quả tìm kiếm) rồi phân trang ngay trên client
function ProjectStudentModal({ show, onHide, projectId }) {
    const { service } = useManageService();
    const [project, setProject] = useState(null);
    const [searchResults, setSearchResults] = useState([]);
    const [selectedIds, setSelectedIds] = useState([]);
    const [search, setSearch] = useState('');
    const [inputValue, setInputValue] = useState('');
    const [searching, setSearching] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

    const loadProject = useCallback(async () => {
        const res = await service.getProjectDetail(projectId);
        setProject(res.project);
    }, [service, projectId]);

    useEffect(() => {
        if (!show || !projectId) return;
        setProject(null);
        setError('');
        setSelectedIds([]);
        setInputValue('');
        setSearch('');
        setPage(1);
        loadProject().catch(err => setError(err.response?.data?.message || 'Lỗi khi tải lớp đồ án'));
    }, [show, projectId, loadProject]);

    useEffect(() => {
        if (!show || !search.trim()) {
            setSearchResults([]);
            return;
        }
        setSearching(true);
        service.getStudentsForProjectModal(search)
            .then(res => setSearchResults(res.students))
            .catch(() => setError('Lỗi khi tìm sinh viên'))
            .finally(() => setSearching(false));
    }, [show, search, service]);

    useEffect(() => {
        const timer = setTimeout(() => setSearch(inputValue), 500);
        return () => clearTimeout(timer);
    }, [inputValue]);

    const members = project?.members || [];
    // lớp đã có đề tài / báo cáo / điểm của bất kỳ sinh viên nào thì chỉ xem danh sách (backend cũng chặn)
    // dùng cờ hasData của backend vì giáo vụ không nhận dữ liệu từng sinh viên
    const locked = !!project?.hasData;
    const memberIds = new Set(members.map(m => m.student?._id));
    const availableStudents = searchResults.filter(s => !memberIds.has(s._id));
    // xóa bớt sinh viên làm trang hiện tại không còn thì hiện trang cuối
    const totalPages = Math.max(Math.ceil(members.length / limit), 1);
    const currentPage = Math.min(page, totalPages);
    const pageMembers = members.slice((currentPage - 1) * limit, currentPage * limit);

    const handleAdd = async () => {
        if (selectedIds.length === 0) return;
        try {
            setSaving(true);
            setError('');
            await service.addStudentsToProject(projectId, selectedIds);
            setSelectedIds([]);
            await loadProject();
        } catch (err) {
            setError(err.response?.data?.message || 'Thêm sinh viên vào lớp đồ án thất bại');
        } finally {
            setSaving(false);
        }
    };

    const handleRemove = async (student) => {
        if (!window.confirm(`Xóa sinh viên ${student.name} - ${student.code} khỏi lớp đồ án?`)) return;
        try {
            setSaving(true);
            setError('');
            await service.removeStudentFromProject(projectId, student._id);
            await loadProject();
        } catch (err) {
            setError(err.response?.data?.message || 'Xóa sinh viên khỏi lớp đồ án thất bại');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal show={show} onHide={onHide} backdrop="static" keyboard={false} centered size="lg">
            <Modal.Header closeButton>
                <Modal.Title>Quản lý sinh viên trong lớp đồ án</Modal.Title>
            </Modal.Header>

            <Modal.Body>
                {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
                {!project ? (
                    !error && (
                        <div>
                            <Spinner animation="border" role="status"></Spinner>
                            <span>Đang tải thông tin...</span>
                        </div>
                    )
                ) : (
                    <>
                        <Container>
                            <InfoRow label="Mã học phần" value={project.subjectCode} />
                            <InfoRow label="Học phần" value={project.name} />
                            <InfoRow label="Mã lớp đồ án" value={project.projectCode} />
                            <InfoRow label="Học kỳ" value={project.semester} />
                            <InfoRow label="Giảng viên" value={project.teacher?.name} />
                            <InfoRow label="Số lượng sinh viên" value={members.length} />
                        </Container>

                        <Container>
                            {locked ? (
                                <Alert variant="info">
                                    Lớp đồ án đã có đề tài, báo cáo hoặc điểm của sinh viên, không thể thêm hoặc xóa sinh viên.
                                </Alert>
                            ) : (
                                <Form.Control placeholder="Tìm theo tên / MSSV" className="mb-3" value={inputValue}
                                    onChange={(e) => setInputValue(e.target.value)} />
                            )}

                            {locked ? null : searching ? (
                                <div>
                                    <Spinner animation="border" role="status"></Spinner>
                                    <span>Đang tìm...</span>
                                </div>
                            ) : search.trim() && (
                                <>
                                    <h6>Kết quả tìm kiếm sinh viên</h6>
                                    {availableStudents.length === 0 ? (
                                        <p className="text-muted">Không có sinh viên phù hợp chưa thuộc lớp.</p>
                                    ) : (
                                        <Table hover size="sm">
                                            <tbody>
                                                {availableStudents.map(s => (
                                                    <tr key={s._id}>
                                                        <td width="40">
                                                            <Form.Check id={`project-student-${s._id}`}
                                                                checked={selectedIds.includes(s._id)}
                                                                onChange={(e) => setSelectedIds(prev =>
                                                                    e.target.checked ? [...prev, s._id] : prev.filter(id => id !== s._id))}
                                                            />
                                                        </td>
                                                        <td>{s.code}</td>
                                                        <td>{s.name}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </Table>
                                    )}
                                </>
                            )}

                            <h6 className="mt-3">Sinh viên trong lớp đồ án</h6>
                            <Table hover size="sm">
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>MSSV</th>
                                        <th>HỌ VÀ TÊN</th>
                                        <th></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageMembers.map((m, index) => (
                                        <tr key={m.student?._id || index}>
                                            <td>{(currentPage - 1) * limit + index + 1}</td>
                                            <td>{m.student?.code}</td>
                                            <td>{m.student?.name}</td>
                                            <td width="40">
                                                {!locked && (
                                                    <Button variant='link' className="icon-btn delete" disabled={saving}
                                                        onClick={() => handleRemove(m.student)}>
                                                        <Trash3 />
                                                    </Button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                            {members.length > 0 && (
                                <TablePagination
                                    page={currentPage}
                                    totalPages={totalPages}
                                    onPageChange={setPage}
                                    limit={limit}
                                    onLimitChange={(size) => { setLimit(size); setPage(1); }}
                                />
                            )}
                        </Container>
                    </>
                )}
            </Modal.Body>

            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide} disabled={saving}>Đóng</Button>
                {!locked && (
                    <Button variant="dark" onClick={handleAdd} disabled={saving || selectedIds.length === 0}>
                        Thêm {selectedIds.length > 0 ? `${selectedIds.length} ` : ''}sinh viên
                    </Button>
                )}
            </Modal.Footer>
        </Modal>
    );
}

export default ProjectStudentModal;
