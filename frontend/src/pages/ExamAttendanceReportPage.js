import { useEffect, useMemo, useState } from "react";
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner, Tab, Table, Tabs } from "react-bootstrap";
import { FileEarmarkSpreadsheet } from "react-bootstrap-icons";
import { Link } from "react-router-dom";
import useManageService from "../hooks/useManageService";
import AttendanceStatusBadge from "../components/AttendanceStatusBadge";
import TablePagination, { DEFAULT_PAGE_SIZE } from "../components/TablePagination";
import { SEMESTERS, DEFAULT_SEMESTER } from "../utils/semester";
import { ATTENDANCE_STATUS, formatDateTime, formatTime } from "../utils/exam";
import {
    REPORT_LEVELS, WARNING_TYPES, ABSENT_REASONS, formatDateKey, formatRate, sortAbsentStudents,
    downloadExamAttendanceReport
} from "../utils/examReport";
import './timetable.css';

// phân trang phía client cho các bảng của báo cáo (dữ liệu đã tải đủ một lần); đổi danh sách thì về trang 1
function usePaged(items) {
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);
    useEffect(() => { setPage(1); }, [items]);
    const totalPages = Math.max(1, Math.ceil(items.length / limit));
    const startIndex = (page - 1) * limit;
    return {
        pageItems: items.slice(startIndex, startIndex + limit),
        startIndex,
        pagination: (
            <TablePagination page={page} totalPages={totalPages} onPageChange={setPage}
                limit={limit} onLimitChange={(size) => { setLimit(size); setPage(1); }} />
        )
    };
}

function SummaryCard({ title, value, detail, variant }) {
    return (
        <Card className="h-100" border={variant}>
            <Card.Body className="py-2">
                <div className="text-muted small">{title}</div>
                <div className="fs-4 fw-bold">{value}</div>
                {detail && <div className="small">{detail}</div>}
            </Card.Body>
        </Card>
    );
}

// báo cáo hậu kiểm điểm danh thi theo học kỳ (admin, giáo vụ): tổng quan, lớp thi, sinh viên vắng thi, cảnh báo
function ExamAttendanceReportPage() {
    const { service, basePath } = useManageService();
    const [semester, setSemester] = useState(DEFAULT_SEMESTER);
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState('');
    // bộ lọc của từng tab (chỉ ảnh hưởng hiển thị, file Excel luôn đủ)
    const [statusFilter, setStatusFilter] = useState('');
    const [onlyWarned, setOnlyWarned] = useState(false);
    const [levelFilter, setLevelFilter] = useState('');

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        service.getExamAttendanceReport(semester)
            .then(data => { if (!cancelled) setReport(data); })
            .catch(err => {
                if (cancelled) return;
                setReport(null);
                setError(err.response?.data?.message || 'Lỗi khi tải báo cáo hậu kiểm');
            })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [service, semester]);

    const rooms = useMemo(() => (report?.rooms || [])
        .filter(r => (!statusFilter || r.status === statusFilter) && (!onlyWarned || r.warningCount > 0)), [report, statusFilter, onlyWarned]);
    const absentStudents = useMemo(() => sortAbsentStudents(report?.absentStudents || []), [report]);
    const warnings = useMemo(() => (report?.warnings || [])
        .filter(w => !levelFilter || w.level === levelFilter), [report, levelFilter]);

    const roomPage = usePaged(rooms);
    const absentPage = usePaged(absentStudents);
    const warningPage = usePaged(warnings);

    const examLink = (item) => `${basePath}/class/${item.classId}/exam/${encodeURIComponent(item.examCode)}`;

    const handleExport = async () => {
        setExporting(true);
        try {
            await downloadExamAttendanceReport(report);
        } catch (err) {
            setError('Lỗi khi xuất file Excel');
        } finally {
            setExporting(false);
        }
    };

    const summary = report?.summary;

    return (
        <div>
            <h1 className="timetable-title">Hậu kiểm điểm danh thi</h1>
            <Row className="align-items-center mb-3 g-2">
                <Col md={3}>
                    <Form.Select value={semester} onChange={(e) => setSemester(e.target.value)}>
                        {SEMESTERS.map(s => <option key={s} value={s}>Học kỳ {s}</option>)}
                    </Form.Select>
                </Col>
                <Col className="text-end">
                    <Button variant="success" onClick={handleExport} disabled={!report || loading || exporting}>
                        <FileEarmarkSpreadsheet size={18} className="me-2" />
                        {exporting ? 'Đang xuất...' : 'Xuất Excel'}
                    </Button>
                </Col>
            </Row>

            {error && <Alert variant="danger" dismissible onClose={() => setError('')}>{error}</Alert>}

            {loading && (
                <div>
                    <Spinner animation="border" role="status"></Spinner>
                    <span>Đang tải báo cáo...</span>
                </div>
            )}

            {!loading && summary && summary.examCount === 0 && (
                <Alert variant="info">Học kỳ {semester} chưa có lớp thi nào.</Alert>
            )}

            {!loading && summary && summary.examCount > 0 && (
                <>
                    <Row className="g-2 mb-3">
                        <Col md={3}>
                            <SummaryCard title="Lớp thi" value={summary.examCount}
                                detail={`${summary.finalized} đã chốt · ${summary.reopened} mở chốt · ${summary.open} đang điểm danh · ${summary.none} chưa điểm danh`} />
                        </Col>
                        <Col md={3}>
                            <SummaryCard title="Có mặt" value={`${summary.present}/${summary.students}`}
                                detail={`Tỷ lệ ${formatRate(summary.present, summary.students)}${summary.pending ? ` · ${summary.pending} chưa điểm danh` : ''}`} />
                        </Col>
                        <Col md={3}>
                            <SummaryCard title="Vắng thi" value={summary.absent + summary.notTaken}
                                detail={`${summary.absent} bị đánh vắng · ${summary.notTaken} không được điểm danh`} />
                        </Col>
                        <Col md={3}>
                            <SummaryCard title="Cảnh báo" value={summary.warnings.danger + summary.warnings.warning + summary.warnings.info}
                                variant={summary.warnings.danger ? 'danger' : undefined}
                                detail={`${summary.warnings.danger} nghiêm trọng · ${summary.warnings.warning} cần xem lại · ${summary.warnings.info} lưu ý`} />
                        </Col>
                    </Row>

                    <Tabs defaultActiveKey="rooms" className="mb-3">
                        <Tab eventKey="rooms" title={`Lớp thi (${report.rooms.length})`}>
                            <Row className="align-items-center mb-2 g-2">
                                <Col md={3}>
                                    <Form.Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                                        <option value="">Tất cả trạng thái</option>
                                        {Object.entries(ATTENDANCE_STATUS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
                                    </Form.Select>
                                </Col>
                                <Col md={4}>
                                    <Form.Check type="checkbox" id="only-warned" label="Chỉ lớp thi có cảnh báo"
                                        checked={onlyWarned} onChange={(e) => setOnlyWarned(e.target.checked)} />
                                </Col>
                            </Row>
                            <Table bordered hover responsive className="timetable-table">
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>MÃ LỚP THI</th>
                                        <th>HỌC PHẦN</th>
                                        <th>MÃ LỚP HỌC</th>
                                        <th>PHÒNG</th>
                                        <th>THỜI GIAN</th>
                                        <th>CÓ MẶT / SĨ SỐ</th>
                                        <th>VẮNG</th>
                                        <th>TRẠNG THÁI</th>
                                        <th>CẢNH BÁO</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {roomPage.pageItems.map((r, index) => (
                                        <tr key={`${r.classId}-${r.examCode}`}>
                                            <td className="text-center">{roomPage.startIndex + index + 1}</td>
                                            <td><Link to={examLink(r)}>{r.examCode}</Link></td>
                                            <td className="subject-name">{r.subjectCode} - {r.subjectName}</td>
                                            <td>{r.classCode}</td>
                                            <td>{r.room}</td>
                                            <td>{formatDateTime(r.startTime)} - {formatTime(r.endTime)}</td>
                                            <td className="text-center">
                                                {r.present}/{r.total}
                                                {r.pending > 0 && <div className="small text-muted">{r.pending} chưa điểm danh</div>}
                                            </td>
                                            <td className="text-center">
                                                {r.absent + r.notTaken}
                                                {r.notTaken > 0 && <div className="small text-muted">{r.notTaken} không được điểm danh</div>}
                                            </td>
                                            <td className="text-center"><AttendanceStatusBadge status={r.status} /></td>
                                            <td className="text-center">{r.warningCount > 0 ? <Badge bg="danger">{r.warningCount}</Badge> : ''}</td>
                                        </tr>
                                    ))}
                                    {rooms.length === 0 && <tr><td colSpan={10} className="text-center text-muted">Không có lớp thi phù hợp</td></tr>}
                                </tbody>
                            </Table>
                            {roomPage.pagination}
                        </Tab>

                        <Tab eventKey="absent" title={`Sinh viên vắng thi (${absentStudents.length})`}>
                            <Table bordered hover responsive className="timetable-table">
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>MSSV</th>
                                        <th>HỌ VÀ TÊN</th>
                                        <th>HỌC PHẦN</th>
                                        <th>MÃ LỚP THI</th>
                                        <th>PHÒNG</th>
                                        <th>NGÀY THI</th>
                                        <th>LÝ DO</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {absentPage.pageItems.map((a, index) => (
                                        <tr key={`${a.classId}-${a.examCode}-${a.student.id}`}>
                                            <td className="text-center">{absentPage.startIndex + index + 1}</td>
                                            <td>{a.student.code}</td>
                                            <td>{a.student.name}</td>
                                            <td className="subject-name">{a.subjectCode} - {a.subjectName}</td>
                                            <td><Link to={examLink(a)}>{a.examCode}</Link></td>
                                            <td>{a.room}</td>
                                            <td>{formatDateKey(a.date)}</td>
                                            <td className={a.reason === 'not_taken' ? 'text-danger' : ''}>{ABSENT_REASONS[a.reason]}</td>
                                        </tr>
                                    ))}
                                    {absentStudents.length === 0 && <tr><td colSpan={8} className="text-center text-muted">Không có sinh viên vắng thi</td></tr>}
                                </tbody>
                            </Table>
                            {absentPage.pagination}
                        </Tab>

                        <Tab eventKey="warnings" title={`Cảnh báo (${report.warnings.length})`}>
                            <Row className="align-items-center mb-2 g-2">
                                <Col md={3}>
                                    <Form.Select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
                                        <option value="">Tất cả mức độ</option>
                                        {Object.entries(REPORT_LEVELS).map(([key, l]) => <option key={key} value={key}>{l.label}</option>)}
                                    </Form.Select>
                                </Col>
                                <Col className="small text-muted">
                                    Ngưỡng: điểm danh sớm hơn giờ thi {report.rules.earlyMinutes} phút hoặc sau giờ kết thúc;
                                    độ lệch khuôn mặt &gt; {report.rules.faceNearThreshold}; tỷ lệ vắng &gt; {formatRate(report.rules.highAbsentRate, 1)}.
                                </Col>
                            </Row>
                            <Table bordered hover responsive className="timetable-table">
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>MỨC ĐỘ</th>
                                        <th>LOẠI</th>
                                        <th>MÃ LỚP THI</th>
                                        <th>NGÀY THI</th>
                                        <th>SINH VIÊN</th>
                                        <th>NỘI DUNG</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {warningPage.pageItems.map((w, index) => (
                                        <tr key={warningPage.startIndex + index}>
                                            <td className="text-center">{warningPage.startIndex + index + 1}</td>
                                            <td className="text-center">
                                                <Badge bg={REPORT_LEVELS[w.level].bg} text={w.level === 'warning' ? 'dark' : undefined}>{REPORT_LEVELS[w.level].label}</Badge>
                                            </td>
                                            <td>{WARNING_TYPES[w.type] ?? w.type}</td>
                                            <td><Link to={examLink(w)}>{w.examCode}</Link></td>
                                            <td>{formatDateKey(w.date)}</td>
                                            <td>{w.student ? `${w.student.code} - ${w.student.name}` : ''}</td>
                                            <td>{w.message}</td>
                                        </tr>
                                    ))}
                                    {warnings.length === 0 && <tr><td colSpan={7} className="text-center text-muted">Không có cảnh báo</td></tr>}
                                </tbody>
                            </Table>
                            {warningPage.pagination}
                        </Tab>
                    </Tabs>
                </>
            )}
        </div>
    );
}

export default ExamAttendanceReportPage;
