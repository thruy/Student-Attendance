import { useCallback, useEffect, useState } from 'react';
import { Table, Spinner, Alert, Button, Form, Row, Col, InputGroup, FormLabel } from 'react-bootstrap';
import { Trash3, Pen, InfoCircle, JournalPlus, Search, PersonFillGear } from 'react-bootstrap-icons';
import { useNavigate } from 'react-router-dom';
import adminService from '../services/adminService';
import academicAffairService from '../services/academicAffairService';
import teacherService from '../services/teacherService';
import ProjectFormModal from '../components/ProjectFormModal';
import ProjectStudentModal from '../components/ProjectStudentModal';
import TablePagination, { DEFAULT_PAGE_SIZE } from '../components/TablePagination';
import { DEFAULT_PROJECT_SEMESTER, PROJECT_SEMESTERS } from '../utils/project';
import './timetable.css';

// khác biệt giữa trang lớp đồ án của admin (thêm/sửa/xóa, quản lý sinh viên, chấm điểm), giáo vụ (chỉ quản lý lớp,
// không xem đề tài / báo cáo / điểm) và giảng viên (chỉ lớp mình phụ trách)
// canManage: thêm/sửa/xóa lớp, quản lý sinh viên; detailPath: trang đề tài / chấm điểm (null = không có)
const CONFIG = {
    admin: {
        service: adminService,
        canManage: true,
        title: 'Quản lý lớp đồ án',
        detailPath: (projectId) => `/admin/project/${projectId}`
    },
    academic_affair: {
        service: academicAffairService,
        canManage: true,
        title: 'Quản lý lớp đồ án',
        detailPath: null
    },
    teacher: {
        service: teacherService,
        canManage: false,
        title: 'Lớp đồ án phụ trách',
        detailPath: (projectId) => `/teacher/project/${projectId}`
    }
};

// role: 'admin' | 'academic_affair' | 'teacher'
function ProjectManagePage({ role }) {
    const { service, canManage, title, detailPath } = CONFIG[role];
    // giáo vụ không có trang chi tiết nên cũng không thấy số đã nộp / đã chấm
    const showProgress = !!detailPath;
    const navigate = useNavigate();
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    const [totalPages, setTotalPages] = useState(1);
    const [inputValue, setInputValue] = useState('');
    const [selectedSemester, setSelectedSemester] = useState(DEFAULT_PROJECT_SEMESTER);
    const [teachers, setTeachers] = useState([]);
    // lớp đồ án đang sửa (null = thêm mới), showForm: đang mở modal thêm/sửa
    const [editingProject, setEditingProject] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [studentProjectId, setStudentProjectId] = useState(null);

    // tải lại theo đúng bộ lọc hiện tại, dùng chung cho lần đầu và sau khi thêm/sửa/xóa
    const fetchProjects = useCallback(async () => {
        const res = await service.getAllProjects({ page, limit, search, semester: selectedSemester });
        setProjects(res.projects);
        setTotalPages(res.pagination.totalPages);
        // xóa hết lớp ở trang cuối thì lùi về trang cuối mới
        if (res.pagination.totalPages > 0 && page > res.pagination.totalPages) {
            setPage(res.pagination.totalPages);
        }
    }, [service, page, limit, search, selectedSemester]);

    useEffect(() => {
        setLoading(true);
        fetchProjects()
            .then(() => setError(''))
            .catch(err => setError(err.response?.data?.message || 'Lỗi khi lấy danh sách lớp đồ án'))
            .finally(() => setLoading(false));
    }, [fetchProjects]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(inputValue);
            setPage(1); // khi search mới → quay về trang 1
        }, 500);
        return () => clearTimeout(timer);
    }, [inputValue]);

    // danh sách giảng viên để chọn trong modal thêm/sửa (admin, giáo vụ)
    useEffect(() => {
        if (!canManage) return;
        service.getTeachersForProjectModal('')
            .then(res => setTeachers(res.teachers))
            .catch(() => setError('Lỗi khi lấy danh sách giảng viên'));
    }, [canManage, service]);

    const openAdd = () => { setEditingProject(null); setShowForm(true); };
    const openEdit = (project) => { setEditingProject(project); setShowForm(true); };

    // lỗi để ProjectFormModal hiển thị
    const handleSave = async (form) => {
        if (editingProject) {
            await service.updateProjectInfo(editingProject._id, form);
        } else {
            await service.createProject(form);
        }
        setShowForm(false);
        await fetchProjects();
    };

    const handleDelete = async (project) => {
        if (!window.confirm(`Bạn có chắc chắn muốn xóa lớp đồ án ${project.projectCode} - ${project.name}?`)) return;
        try {
            const res = await service.deleteProject(project._id);
            alert(res.message || 'Đã xóa lớp đồ án');
            await fetchProjects();
        } catch (err) {
            alert(err.response?.data?.message || 'Xóa lớp đồ án thất bại');
        }
    };

    const closeStudentModal = () => {
        setStudentProjectId(null);
        fetchProjects().catch(() => setError('Lỗi khi lấy danh sách lớp đồ án'));
    };

    return (
        <div>
            <h1 className="timetable-title">{title}</h1>
            <div>
                <Row className='align-items-center'>
                    <Col md={2}>
                        <FormLabel className='fw-bold ms-1'>Học kỳ</FormLabel>
                    </Col>
                </Row>

                <Row className="align-items-center mb-4">
                    <Col md={2}>
                        <Form.Select value={selectedSemester} className="semester-select"
                            onChange={(e) => { setSelectedSemester(e.target.value); setPage(1); }}>
                            {PROJECT_SEMESTERS.map(item => <option key={item} value={item}>{item}</option>)}
                        </Form.Select>
                    </Col>
                    <Col md={6}>
                        <InputGroup className="student-search">
                            <InputGroup.Text><Search /></InputGroup.Text>
                            <Form.Control type="text" placeholder="Tìm theo mã học phần, tên, mã lớp đồ án" value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)} />
                        </InputGroup>
                    </Col>
                    {canManage && (
                        <Col md={4} className="text-end">
                            <Button className="add-student-btn" onClick={openAdd}>
                                <JournalPlus size={18} className="me-2" />Thêm lớp đồ án
                            </Button>
                        </Col>
                    )}
                </Row>

                {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

                <Table bordered hover responsive className="timetable-table">
                    <thead>
                        <tr>
                            <th>STT</th>
                            <th>MÃ HỌC PHẦN</th>
                            <th>HỌC PHẦN ĐỒ ÁN</th>
                            <th>MÃ LỚP ĐỒ ÁN</th>
                            {canManage && <th>GIẢNG VIÊN</th>}
                            <th>SỐ SINH VIÊN</th>
                            {showProgress && <th>ĐÃ NỘP BÁO CÁO</th>}
                            {showProgress && <th>ĐÃ CHẤM</th>}
                            <th>THAO TÁC</th>
                        </tr>
                    </thead>
                    <tbody>
                        {projects.map((prj, index) => (
                            <tr key={prj._id}>
                                <td className="text-center">{(page - 1) * limit + index + 1}</td>
                                <td className="text-center">{prj.subjectCode}</td>
                                <td>{prj.name}</td>
                                <td className="text-center">{prj.projectCode}</td>
                                {canManage && <td>{prj.teacher?.name}</td>}
                                <td className="text-center">{prj.studentCount}</td>
                                {showProgress && <td className="text-center">{prj.submittedCount}/{prj.studentCount}</td>}
                                {showProgress && <td className="text-center">{prj.gradedCount}/{prj.studentCount}</td>}
                                <td className="text-center">
                                    <div className="action-icons">
                                        {detailPath && (
                                            <Button variant='link' className="icon-btn info" title="Chi tiết, chấm điểm"
                                                onClick={() => navigate(detailPath(prj._id))}>
                                                <InfoCircle />
                                            </Button>
                                        )}
                                        {canManage && (
                                            <>
                                                {/* giống lớp học: đã có đề tài / báo cáo / điểm thì không sửa được thông tin lớp (backend cũng chặn) */}
                                                <span title={prj.hasData ? 'Lớp đồ án đã có đề tài, báo cáo hoặc điểm, không thể chỉnh sửa' : 'Sửa thông tin'}>
                                                    <Button variant='link' className="icon-btn edit" disabled={prj.hasData}
                                                        onClick={() => openEdit(prj)}>
                                                        <Pen />
                                                    </Button>
                                                </span>
                                                <Button variant='link' className='icon-btn manage' title="Quản lý sinh viên"
                                                    onClick={() => setStudentProjectId(prj._id)}>
                                                    <PersonFillGear />
                                                </Button>
                                                {/* backend cũng chặn xóa khi sinh viên đã có đề tài / báo cáo / điểm */}
                                                <span title={prj.hasData ? 'Lớp đồ án đã có đề tài, báo cáo hoặc điểm, không thể xóa' : undefined}>
                                                    <Button variant='link' className="icon-btn delete" disabled={prj.hasData}
                                                        onClick={() => handleDelete(prj)}>
                                                        <Trash3 />
                                                    </Button>
                                                </span>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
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
                        <Alert.Heading>Không có lớp đồ án nào!</Alert.Heading>
                    </Alert>
                )}

                <TablePagination
                    page={page}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    limit={limit}
                    onLimitChange={(size) => { setLimit(size); setPage(1); }}
                />
            </div>

            {canManage && (
                <>
                    <ProjectFormModal show={showForm} onHide={() => setShowForm(false)} project={editingProject}
                        teachers={teachers} onSave={handleSave} />
                    <ProjectStudentModal show={!!studentProjectId} onHide={closeStudentModal} projectId={studentProjectId} />
                </>
            )}
        </div>
    );
}

export default ProjectManagePage;
