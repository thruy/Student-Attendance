import { useCallback, useEffect, useState } from 'react';
import useManageService from '../hooks/useManageService';
import { Table, Spinner, Alert, Button, Form, Row, Col, InputGroup, FormLabel } from 'react-bootstrap';
import { Trash3, Pen, InfoCircle, JournalPlus, Search, PersonFillGear } from 'react-bootstrap-icons'
import { useNavigate } from 'react-router-dom';
import ClassEditModal from '../components/ClassEditModal';
import ClassAddModal from '../components/ClassAddModal';
import ClassStudentModal from '../components/ClassStudentModal';
import TablePagination, { DEFAULT_PAGE_SIZE } from '../components/TablePagination';
import './timetable.css';
import { formatSchedule } from '../utils/schedule';

const ALL_TEACHERS_LIMIT = 1000;

function ClassManagePage() {
    const { service, basePath } = useManageService();
    const [classes, setClasses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    const [totalPages, setTotalPages] = useState(1);
    const [inputValue, setInputValue] = useState('');
    const [chosenClass, setChosenClass] = useState(null);
    const [showEdit, setShowEdit] = useState(false);
    const [showAdd, setShowAdd] = useState(false);
    const [selectedSemester, setSelectedSemester] = useState("20251");
    const [teachers, setTeachers] = useState([]);
    const [showAddStudents, setShowAddStudents] = useState(false);
    const navigate = useNavigate();
    const semesters = ['20252', '20251', '20243', '20242', '20241', '20233', '20232', '20231'];

    // tải lại theo đúng bộ lọc hiện tại (trang, số dòng, tìm kiếm, học kỳ), dùng chung cho lần đầu và sau khi thêm/sửa/xóa
    const fetchClasses = useCallback(async () => {
        const res = await service.getAllClasses({ page, limit, search, semester: selectedSemester });
        setClasses(res.classes);
        setTotalPages(res.pagination.totalPages);
        // xóa hết lớp ở trang cuối thì lùi về trang cuối mới
        if (res.pagination.totalPages > 0 && page > res.pagination.totalPages) {
            setPage(res.pagination.totalPages);
        }
    }, [service, page, limit, search, selectedSemester]);

    useEffect(() => {
        fetchClasses()
            .catch(() => setError('Lỗi lấy danh sách lớp học'))
            .finally(() => setLoading(false));
    }, [fetchClasses]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(inputValue);
            setPage(1); // khi search mới → quay về trang 1
        }, 500); // delay 500ms

        return () => { clearTimeout(timer); };
    }, [inputValue]);

    // toàn bộ giảng viên để chọn trong modal thêm/sửa lớp (API mặc định chỉ trả 8)
    useEffect(() => {
        service.getAllTeacher({ page: 1, limit: ALL_TEACHERS_LIMIT, search: '' })
            .then(data => setTeachers(data.teachers))
            .catch(() => setError('Lỗi lấy danh sách giảng viên'));
    }, [service]);

    const handleCreateClass = async (form) => {
        try {
            await service.createClass(form);
            setShowAdd(false);
            await fetchClasses();
        } catch (err) {
            alert(err.response?.data?.message || "Lỗi tạo lớp");
        }
    };

    const handleEditClass = async (cls) => {
        const data = await service.getClassDetail(cls._id);
        setChosenClass(data.class);
        setShowEdit(true);
    }

    const handleAddStudentToClass = async (cls) => {
        const data = await service.getClassDetail(cls._id);
        setChosenClass(data.class);
        setShowAddStudents(true);
    }

    const handleUpdateClass = async (id, data) => {
        try {
            await service.updateClass(id, data);
            setShowEdit(false);
            await fetchClasses();
        } catch (err) {
            setError(err.response?.data?.message || 'Lỗi khi cập nhật thông tin lớp học')
        }
    }

    const handleDeleteClass = async (classId) => {
        const confirmDelete = window.confirm('Bạn có chắc chắn muốn xóa lớp học này không?');
        if (!confirmDelete) return;
        try {
            setLoading(true);
            await service.deleteClass(classId);
            await fetchClasses();
            alert('Xóa lớp học thành công');
        } catch (err) {
            console.error(err);
            alert(err.response?.data?.message || 'Xóa lớp học thất bại');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div>
            <h1 className="timetable-title">Quản lý lớp học</h1>
            <div>
                <div>
                    <Row className='align-items-center'>
                        <Col md={2}>
                            <FormLabel className='fw-bold ms-1'>Học kỳ</FormLabel>
                        </Col>
                        <Col md={10}></Col>
                    </Row>

                    <Row className="align-items-center mb-4">
                        <Col md={2}>
                            <Form.Select value={selectedSemester} onChange={(e) => { setSelectedSemester(e.target.value); setPage(1); }} className="semester-select" >
                                {semesters.map((item) => (
                                    <option key={item} value={item}>{item}</option>
                                ))}
                            </Form.Select>
                        </Col>
                        {/* Search */}
                        <Col md={6}>
                            <InputGroup className="student-search">
                                <InputGroup.Text><Search /></InputGroup.Text>
                                <Form.Control type="text" placeholder="Tìm kiếm" value={inputValue} onChange={(e) => { setInputValue(e.target.value) }} />
                            </InputGroup>
                        </Col>
                        {/* Add button */}
                        <Col md={4} className="text-end">
                            <Button className="add-student-btn" onClick={() => setShowAdd(true)}>
                                <JournalPlus size={18} className="me-2" />Thêm lớp học
                            </Button>
                        </Col>
                    </Row>
                </div>

                <Table bordered hover responsive className="timetable-table">
                    <thead>
                        <tr>
                            <th>STT</th>
                            <th>MÃ HỌC PHẦN</th>
                            <th>HỌC PHẦN</th>
                            <th>MÃ LỚP HỌC</th>
                            <th>LOẠI LỚP</th>
                            <th>GIẢNG VIÊN</th>
                            <th>LỊCH HỌC</th>
                            <th>THAO TÁC</th>
                        </tr>
                    </thead>

                    <tbody>
                        {classes.map((cls, index) => (
                            <tr key={cls._id}>
                                <td>{(page - 1) * limit + index + 1}</td>
                                <td className="text-center">{cls.subjectCode}</td>
                                <td >{cls.name}</td>
                                <td className="text-center">{cls.classCode}</td>
                                <td className='text-center'>{cls.type}</td>
                                <td>{cls.teacherId.name}</td>
                                <td>{formatSchedule(cls.schedule)}</td>
                                <td className='text-center'>
                                    <div className="action-icons">
                                        <Button variant='link' className="icon-btn info" onClick={() => navigate(`${basePath}/class/${cls._id}`)}><InfoCircle /></Button>
                                        {/* lớp đã có dữ liệu điểm danh thì không sửa được thông tin (backend cũng chặn) */}
                                        <span title={cls.hasAttendance ? 'Lớp học đã có dữ liệu điểm danh, không thể chỉnh sửa' : undefined}>
                                            <Button variant='link' className="icon-btn edit" disabled={cls.hasAttendance} onClick={() => handleEditClass(cls)}><Pen /></Button>
                                        </span>
                                        <Button variant='link' className='icon-btn manage' onClick={() => handleAddStudentToClass(cls)}><PersonFillGear /></Button>
                                        <Button variant='link' className="icon-btn delete" onClick={() => handleDeleteClass(cls._id)}><Trash3 /></Button>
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

                {classes.length === 0 && (
                    <Alert variant="info">
                        <Alert.Heading>Không có lớp học nào!</Alert.Heading>
                    </Alert>
                )}

                {error && (
                    <Alert variant="danger">
                        <Alert.Heading>Lỗi khi tải dữ liệu!</Alert.Heading>
                        <p>{error}</p>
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

            <ClassEditModal show={showEdit} onHide={() => setShowEdit(false)} classInfo={chosenClass} onSave={handleUpdateClass} teachers={teachers} />
            <ClassAddModal show={showAdd} onHide={() => setShowAdd(false)} onSave={handleCreateClass} teachers={teachers} />
            <ClassStudentModal show={showAddStudents} onHide={() => setShowAddStudents(false)} classInfo={chosenClass} />
        </div>
    );
}

export default ClassManagePage;
