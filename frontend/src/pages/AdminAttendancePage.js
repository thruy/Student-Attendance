import { Button, Container, Form, Spinner, Alert } from "react-bootstrap";
import { useNavigate, useParams } from "react-router-dom";
import adminService from "../services/adminService";
import useManageService from "../hooks/useManageService";
import ClassDetailCard from "../components/ClassDetailCard";
import AttendanceTable from "../components/AttendanceTable";
import ManualAttendancePicker from "../components/ManualAttendancePicker";
import TablePagination, { DEFAULT_PAGE_SIZE } from "../components/TablePagination";
import { useClassAttendance } from "../hooks/useClassAttendance";
import { useCallback, useState } from "react";

// chi tiết lớp của admin (kèm điểm danh) và giáo vụ (chỉ thông tin lớp + chia lớp thi, không xem điểm danh)
function AdminAttendancePage() {
    const { classId } = useParams();
    const navigate = useNavigate();
    const { service, basePath, isAdmin } = useManageService();
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    const fetchData = useCallback(() => service.getClassDetail(classId, { page, limit }), [service, classId, page, limit]);
    const { classInfo, students, pagination, attendances, attendanceDates, attendanceMap, loading, loadData } = useClassAttendance(fetchData);
    // điểm danh thủ công cần cả lớp, bảng chỉ có một trang
    const loadAllStudents = async () => {
        try {
            const res = await service.getClassDetail(classId);
            return res.class.students;
        } catch (err) {
            setError(err.response?.data?.message || 'Lỗi khi tải danh sách sinh viên');
            throw err;
        }
    };

    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    // 'manual' | 'delete' | null
    const [mode, setMode] = useState(null);
    const [deleteDate, setDeleteDate] = useState('');

    const handleSaveAttendance = async (date, records) => {
        try {
            await adminService.saveAttendance({ classId, date, type: "manual", records });
            await loadData();
        } catch (err) {
            setError(err.response?.data?.message || "Lỗi lưu điểm danh");
            throw err;
        }
    };

    const deleteAttendance = async (date) => {
        if (!classId || !date) return;
        const confirmDelete = window.confirm(`Bạn có chắc chắn muốn xóa phiên điểm danh ngày ${date} không?`);
        if (!confirmDelete) return;

        try {
            setDeleting(true);
            await adminService.deleteAttendance(classId, date);
            await loadData();
            setDeleteDate('');
        } catch (err) {
            setError(`Xóa phiên điểm danh thất bại: ${err.response?.data?.message}`);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <>
            <ClassDetailCard classInfo={classInfo}>
                <Container className="mt-4">
                    {isAdmin && (
                        <>
                            <Button variant="dark" className="me-2" onClick={() => setMode('manual')}>Điểm danh thủ công</Button>
                            <Button variant="dark" className="me-2" disabled>Điểm danh tự động</Button>
                            <Button variant="dark" className="me-2" onClick={() => setMode('delete')}>Xóa phiên điểm danh</Button>
                        </>
                    )}
                    <Button variant="dark" onClick={() => navigate(`${basePath}/class/${classId}/exam`)}>Chia lớp thi</Button>
                    {isAdmin && <ManualAttendancePicker show={mode === 'manual'} loadStudents={loadAllStudents} attendances={attendances} onSave={handleSaveAttendance} />}
                    {isAdmin && mode === 'delete' && (
                        <div className="d-flex align-items-center gap-3 mt-3">
                            <Form.Select
                                value={deleteDate}
                                onChange={(e) => setDeleteDate(e.target.value)}
                                className="mt-3" style={{ width: '300px' }}
                            >
                                <option value="">Xóa phiên ngày</option>
                                {attendanceDates.map(d => (
                                    <option key={d} value={d}>{d}</option>
                                ))}
                            </Form.Select>
                            <Button className="mt-3" onClick={() => deleteAttendance(deleteDate)} disabled={!deleteDate}>Xóa</Button>
                        </div>
                    )}
                </Container>

                {/* giáo vụ chỉ thấy danh sách sinh viên, không có cột điểm danh theo ngày */}
                <AttendanceTable students={students} attendanceDates={isAdmin ? attendanceDates : []} attendanceMap={attendanceMap}
                    startIndex={(page - 1) * limit} />
                <TablePagination
                    page={page}
                    totalPages={pagination?.totalPages ?? 1}
                    onPageChange={setPage}
                    limit={limit}
                    onLimitChange={(size) => { setLimit(size); setPage(1); }}
                />

                {(loading || deleting) && (
                    <div>
                        <Spinner animation="border" role="status"></Spinner>
                        <span>Đang tải thông tin...</span>
                    </div>
                )}

                {error && (
                    <Alert variant="danger" dismissible onClose={() => setError('')}>
                        <Alert.Heading>Lỗi khi tải dữ liệu!</Alert.Heading>
                        <p>{error}</p>
                    </Alert>
                )}
            </ClassDetailCard>
        </>
    )
}

export default AdminAttendancePage;
