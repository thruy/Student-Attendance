import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Col, Form, FormLabel, InputGroup, Row, Spinner, Table } from 'react-bootstrap';
import { Search, Upload } from 'react-bootstrap-icons';
import { useAuth } from '../context/AuthContext';
import studentService from '../services/studentService';
import ReportUploadModal from '../components/ReportUploadModal';
import TablePagination, { DEFAULT_PAGE_SIZE } from '../components/TablePagination';
import { formatDateTime } from '../utils/exam';
import { formatScore } from '../utils/project';
import { DEFAULT_SEMESTER, SEMESTERS } from '../utils/semester';
import './timetable.css';

// các lớp đồ án của sinh viên: đề tài, điểm, nhận xét; nộp / xem lại báo cáo PDF (không nộp lại được khi đã có điểm)
function StudentProjectPage() {
    const { user } = useAuth();
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [search, setSearch] = useState('');
    const [inputValue, setInputValue] = useState('');
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    const [totalPages, setTotalPages] = useState(1);
    const [selectedSemester, setSelectedSemester] = useState(DEFAULT_SEMESTER);
    const [uploadProject, setUploadProject] = useState(null);

    const fetchProjects = useCallback(async () => {
        const res = await studentService.getStudentProjects({ page, limit, search, semester: selectedSemester });
        setProjects(res.projects);
        setTotalPages(res.pagination.totalPages);
    }, [page, limit, search, selectedSemester]);

    useEffect(() => {
        setLoading(true);
        fetchProjects()
            .then(() => setError(''))
            .catch(err => setError(err.response?.data?.message || 'Lỗi khi tải danh sách đồ án'))
            .finally(() => setLoading(false));
    }, [fetchProjects]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(inputValue);
            setPage(1);
        }, 500);
        return () => clearTimeout(timer);
    }, [inputValue]);

    // lỗi để ReportUploadModal hiển thị
    const handleUpload = async (file) => {
        const res = await studentService.uploadReport(uploadProject._id, file);
        setUploadProject(null);
        setSuccess(res.message);
        await fetchProjects();
    };

    return (
        <div>
            <h2 className="timetable-title">Đồ án của {user.name}</h2>

            <Row className='align-items-center'>
                <Col md={2}>
                    <FormLabel className='fw-bold ms-1'>Học kỳ</FormLabel>
                </Col>
            </Row>
            <Row className="align-items-center mb-4">
                <Col md={2}>
                    <Form.Select value={selectedSemester} className="semester-select"
                        onChange={(e) => { setSelectedSemester(e.target.value); setPage(1); }}>
                        {SEMESTERS.map(item => <option key={item} value={item}>{item}</option>)}
                    </Form.Select>
                </Col>
                <Col md={6}>
                    <InputGroup className="student-search">
                        <InputGroup.Text><Search /></InputGroup.Text>
                        <Form.Control type="text" placeholder="Tìm theo mã học phần, tên, mã lớp đồ án" value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)} />
                    </InputGroup>
                </Col>
            </Row>

            {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}
            {success && <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>}

            <Table bordered hover responsive className="timetable-table">
                <thead>
                    <tr>
                        <th>STT</th>
                        <th>MÃ HỌC PHẦN</th>
                        <th>HỌC PHẦN ĐỒ ÁN</th>
                        <th>MÃ LỚP ĐỒ ÁN</th>
                        <th>GIẢNG VIÊN</th>
                        <th style={{ minWidth: '180px' }}>ĐỀ TÀI</th>
                        <th style={{ minWidth: '180px' }}>BÁO CÁO</th>
                        <th>ĐIỂM</th>
                        <th style={{ minWidth: '180px' }}>NHẬN XÉT</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    {projects.map((prj, index) => {
                        const graded = prj.score != null;
                        return (
                            <tr key={prj._id}>
                                <td className="text-center fw-bold">{(page - 1) * limit + index + 1}</td>
                                <td className="text-center">{prj.subjectCode}</td>
                                <td className="subject-name">{prj.name}</td>
                                <td className="text-center">{prj.projectCode}</td>
                                <td>{prj.teacher?.name}</td>
                                <td>{prj.title || <span className="text-muted">Chưa có đề tài</span>}</td>
                                <td>
                                    {prj.hasReport ? (
                                        <>
                                            <a href={studentService.reportUrl(prj._id, prj.submittedAt)} target="_blank" rel="noreferrer">
                                                {prj.originalFileName || 'Báo cáo.pdf'}
                                            </a>
                                            <div className="small text-muted">{formatDateTime(prj.submittedAt)}</div>
                                        </>
                                    ) : <span className="text-muted">Chưa nộp</span>}
                                </td>
                                <td className="text-center fw-bold">{formatScore(prj.score) || <span className="text-muted fw-normal">-</span>}</td>
                                <td style={{ whiteSpace: 'pre-line' }}>{prj.comment}</td>
                                <td className="text-center">
                                    <span title={graded ? 'Báo cáo đã được chấm điểm, không thể nộp lại' : undefined}>
                                        <Button variant="dark" size="sm" className="text-nowrap" disabled={graded}
                                            onClick={() => setUploadProject(prj)}>
                                            <Upload className="me-1" />{prj.hasReport ? 'Nộp lại' : 'Nộp báo cáo'}
                                        </Button>
                                    </span>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </Table>

            {loading && (
                <div>
                    <Spinner animation="border" role="status"></Spinner>
                    <span>Đang tải thông tin...</span>
                </div>
            )}

            {!loading && projects.length === 0 && (
                <Alert variant="info">
                    <Alert.Heading>Bạn không có lớp đồ án nào trong học kỳ này!</Alert.Heading>
                </Alert>
            )}

            <TablePagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
                limit={limit}
                onLimitChange={(size) => { setLimit(size); setPage(1); }}
            />

            <ReportUploadModal
                show={!!uploadProject}
                onHide={() => setUploadProject(null)}
                description={uploadProject && `${uploadProject.projectCode} - ${uploadProject.name}`}
                hasReport={!!uploadProject?.hasReport}
                onUpload={handleUpload}
            />
        </div>
    );
}

export default StudentProjectPage;
