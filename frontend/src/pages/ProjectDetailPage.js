import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Container, Spinner, Table } from 'react-bootstrap';
import { Pen, Upload, PersonFillGear } from 'react-bootstrap-icons';
import { useNavigate, useParams } from 'react-router-dom';
import adminService from '../services/adminService';
import teacherService from '../services/teacherService';
import InfoRow from '../components/InfoRow';
import ProjectMemberModal from '../components/ProjectMemberModal';
import ProjectStudentModal from '../components/ProjectStudentModal';
import ReportUploadModal from '../components/ReportUploadModal';
import TablePagination, { DEFAULT_PAGE_SIZE } from '../components/TablePagination';
import { formatDateTime } from '../utils/exam';
import { formatScore } from '../utils/project';
import './timetable.css';

// khác biệt giữa trang chi tiết lớp đồ án của admin (thêm còn quản lý sinh viên) và giảng viên phụ trách
const CONFIG = {
    admin: { service: adminService, canManageStudents: true, backPath: '/admin/project' },
    teacher: { service: teacherService, canManageStudents: false, backPath: '/teacher/project' }
};

// role: 'admin' | 'teacher'
function ProjectDetailPage({ role }) {
    const { service, canManageStudents, backPath } = CONFIG[role];
    const { projectId } = useParams();
    const navigate = useNavigate();
    const [project, setProject] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    // thành viên đang sửa đề tài/điểm, đang nộp thay báo cáo
    const [editingMember, setEditingMember] = useState(null);
    const [uploadMember, setUploadMember] = useState(null);
    const [showStudents, setShowStudents] = useState(false);
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    const [totalPages, setTotalPages] = useState(1);

    // backend xếp sinh viên theo tên kiểu Việt Nam và chỉ trả sinh viên của trang hiện tại
    const loadProject = useCallback(async () => {
        const res = await service.getProjectDetail(projectId, { page, limit });
        setProject(res.project);
        setTotalPages(res.pagination.totalPages);
        // xóa bớt sinh viên làm trang hiện tại không còn thì lùi về trang cuối
        if (res.pagination.totalPages > 0 && page > res.pagination.totalPages) {
            setPage(res.pagination.totalPages);
        }
    }, [service, projectId, page, limit]);

    useEffect(() => {
        loadProject()
            .catch(err => setError(err.response?.data?.message || 'Lỗi khi tải thông tin lớp đồ án'))
            .finally(() => setLoading(false));
    }, [loadProject]);

    const members = (project?.members || []).filter(m => m.student);

    // chỉ gọi API cho phần thay đổi; lỗi để ProjectMemberModal hiển thị
    const handleSaveMember = async ({ title, score, comment }) => {
        const studentId = editingMember.student._id;
        if (title !== (editingMember.title || null)) {
            await service.updateTitleForStudent(projectId, studentId, title);
        }
        if (score !== editingMember.score || comment !== (editingMember.comment || null)) {
            await service.gradeStudent(projectId, studentId, { score, comment });
        }
        setEditingMember(null);
        setSuccess(`Đã lưu thông tin của ${editingMember.student.name}`);
        await loadProject();
    };

    const handleUpload = async (file) => {
        const res = await service.uploadReport(projectId, uploadMember.student._id, file);
        setUploadMember(null);
        setSuccess(res.message);
        await loadProject();
    };

    const closeStudents = () => {
        setShowStudents(false);
        loadProject().catch(() => setError('Lỗi khi tải thông tin lớp đồ án'));
    };

    if (loading) {
        return (
            <div>
                <Spinner animation="border" role="status"></Spinner>
                <span>Đang tải thông tin...</span>
            </div>
        );
    }

    if (!project) {
        return (
            <Alert variant="danger">
                <Alert.Heading>Lỗi khi tải dữ liệu!</Alert.Heading>
                <p>{error}</p>
                <Button variant="outline-dark" onClick={() => navigate(backPath)}>Quay lại</Button>
            </Alert>
        );
    }

    return (
        <Card className="mb-4">
            <Card.Header as="h4" className="text-center fw-bold">{project.name}</Card.Header>
            <Card.Body>
                <Container>
                    <InfoRow label="Mã học phần" value={project.subjectCode} />
                    <InfoRow label="Mã lớp đồ án" value={project.projectCode} />
                    <InfoRow label="Học kỳ" value={project.semester} />
                    <InfoRow label="Giảng viên phụ trách" value={project.teacher && `${project.teacher.name} (${project.teacher.email})`} />
                    <InfoRow label="Số lượng sinh viên"
                        value={`${project.studentCount} (đã nộp báo cáo ${project.submittedCount}, đã chấm ${project.gradedCount})`} />
                </Container>

                <Container className="mt-4">
                    {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
                    {success && <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>}

                    <div className="d-flex align-items-center mb-2">
                        <h5 className="fw-bold mb-0">Danh sách sinh viên</h5>
                        {canManageStudents && (
                            <Button variant="outline-dark" className="ms-auto" onClick={() => setShowStudents(true)}>
                                <PersonFillGear className="me-2" />Quản lý sinh viên
                            </Button>
                        )}
                    </div>

                    {project.studentCount === 0 ? (
                        <Alert variant="info">Lớp đồ án chưa có sinh viên.</Alert>
                    ) : (
                        <>
                            <Table bordered hover responsive className="timetable-table">
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>MSSV</th>
                                        <th>HỌ VÀ TÊN</th>
                                        <th style={{ minWidth: '200px' }}>ĐỀ TÀI</th>
                                        <th style={{ minWidth: '180px' }}>BÁO CÁO</th>
                                        <th>ĐIỂM</th>
                                        <th style={{ minWidth: '180px' }}>NHẬN XÉT</th>
                                        <th>THAO TÁC</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {members.map((m, index) => (
                                        <tr key={m.student._id}>
                                            <td className="text-center">{(page - 1) * limit + index + 1}</td>
                                            <td className="text-center">{m.student.code}</td>
                                            <td>{m.student.name}</td>
                                            <td>{m.title || <span className="text-muted">Chưa giao</span>}</td>
                                            <td>
                                                {m.hasReport ? (
                                                    <>
                                                        <a href={service.reportUrl(projectId, m.student._id, m.submittedAt)} target="_blank" rel="noreferrer">
                                                            {m.originalFileName || 'Báo cáo.pdf'}
                                                        </a>
                                                        <div className="small text-muted">{formatDateTime(m.submittedAt)}</div>
                                                    </>
                                                ) : <span className="text-muted">Chưa nộp</span>}
                                            </td>
                                            <td className="text-center fw-bold">{formatScore(m.score) || <span className="text-muted fw-normal">-</span>}</td>
                                            <td style={{ whiteSpace: 'pre-line' }}>{m.comment}</td>
                                            <td className="text-center">
                                                <div className="action-icons">
                                                    <Button variant="link" className="icon-btn edit" title="Đề tài, chấm điểm"
                                                        onClick={() => setEditingMember(m)}>
                                                        <Pen />
                                                    </Button>
                                                    <Button variant="link" className="icon-btn info" title="Nộp thay báo cáo"
                                                        onClick={() => setUploadMember(m)}>
                                                        <Upload />
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                            <TablePagination
                                page={page}
                                totalPages={totalPages}
                                onPageChange={setPage}
                                limit={limit}
                                onLimitChange={(size) => { setLimit(size); setPage(1); }}
                            />
                        </>
                    )}

                    <Button variant="outline-dark" className="mt-2" onClick={() => navigate(backPath)}>Quay lại</Button>
                </Container>
            </Card.Body>

            <ProjectMemberModal show={!!editingMember} onHide={() => setEditingMember(null)} member={editingMember} onSave={handleSaveMember} />
            <ReportUploadModal
                show={!!uploadMember}
                onHide={() => setUploadMember(null)}
                description={uploadMember && `Nộp thay cho sinh viên ${uploadMember.student.name} (${uploadMember.student.code})`}
                hasReport={!!uploadMember?.hasReport}
                onUpload={handleUpload}
            />
            {canManageStudents && (
                <ProjectStudentModal show={showStudents} onHide={closeStudents} projectId={projectId} />
            )}
        </Card>
    );
}

export default ProjectDetailPage;
