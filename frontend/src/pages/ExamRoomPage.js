import { Alert, Button, Card, Container, Form, Spinner, Table } from "react-bootstrap";
import { CalendarCheck, InfoCircle, Trash3 } from "react-bootstrap-icons";
import Select from "react-select";
import { useNavigate, useParams } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import teacherService from "../services/teacherService";
import adminService from "../services/adminService";
import academicAffairService from "../services/academicAffairService";
import ClassDetailCard from "../components/ClassDetailCard";
import ExamRoomStudentModal from "../components/ExamRoomStudentModal";
import AttendanceStatusBadge from "../components/AttendanceStatusBadge";
import {
    compareVietnameseName, defaultExamCode, nextExamCode, fillRooms, validateExamDraft,
    toDateTimeLocal, fromDateTimeLocal, formatExamErrors
} from "../utils/exam";
import './timetable.css';

// khác biệt giữa trang lớp thi của giảng viên (chỉ xem), admin và giáo vụ (giáo vụ chỉ xem điểm danh)
const CONFIG = {
    teacher: {
        service: teacherService,
        readOnly: true,
        title: 'Danh sách lớp thi',
        backPath: (classId) => `/teacher/teaching/attendance/${classId}`,
        attendancePath: (classId, examCode) => `/teacher/invigilation/${classId}/${encodeURIComponent(examCode)}`
    },
    admin: {
        service: adminService,
        readOnly: false,
        title: 'Chia lớp thi',
        backPath: (classId) => `/admin/class/${classId}`,
        attendancePath: (classId, examCode) => `/admin/class/${classId}/exam/${encodeURIComponent(examCode)}`
    },
    academic_affair: {
        service: academicAffairService,
        readOnly: false,
        title: 'Chia lớp thi',
        backPath: (classId) => `/academic-affair/class/${classId}`,
        attendancePath: (classId, examCode) => `/academic-affair/class/${classId}/exam/${encodeURIComponent(examCode)}`
    }
};

// menu của react-select render ra body để không bị bảng (overflow) cắt mất
const selectProps = {
    menuPortalTarget: document.body,
    styles: { menuPortal: base => ({ ...base, zIndex: 9999 }) },
    noOptionsMessage: () => 'Không có kết quả'
};

// role: 'teacher' | 'admin' | 'academic_affair'
function ExamRoomPage({ role }) {
    const { service, readOnly, title, backPath, attendancePath } = CONFIG[role];
    const { classId } = useParams();
    const navigate = useNavigate();
    const keyRef = useRef(0);

    const [classInfo, setClassInfo] = useState(null);
    // người có thể coi thi: giảng viên và nhân viên
    const [invigilators, setInvigilators] = useState([]);
    const [roomOptions, setRoomOptions] = useState([]);
    const [rows, setRows] = useState([]);
    // lớp thi đã lưu theo mã: chỉ lớp thi đã lưu mới mở được trang điểm danh,
    // lớp thi đã khóa được gửi lại y nguyên dữ liệu gốc khi lưu
    const [savedRooms, setSavedRooms] = useState({});
    // updatedAt của bản đã lưu (null = chưa chia), gửi lại khi lưu/xóa để backend phát hiện người khác đã lưu xen vào
    const [version, setVersion] = useState(null);
    const hasSaved = version !== null;
    // index lớp thi đang mở modal danh sách sinh viên
    const [infoIndex, setInfoIndex] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState([]);
    const [success, setSuccess] = useState('');

    // key chỉ dùng cho React list, không gửi lên backend
    const newRow = useCallback((fields) => ({
        key: keyRef.current++,
        examCode: '', roomId: '', startTime: '', endTime: '', invigilators: [], students: [], locked: false,
        ...fields
    }), []);

    // đưa kết quả đã lưu vào state (bỏ sinh viên không còn trong lớp), chưa chia thì hiện 1 dòng trống
    const applyExam = useCallback((exam, cls) => {
        const ids = new Set(cls.students.map(s => s.id));
        setSavedRooms(Object.fromEntries((exam?.rooms || []).map(r => [r.examCode, r])));
        setRows(exam?.rooms.length
            ? exam.rooms.map(r => newRow({
                ...r,
                startTime: toDateTimeLocal(r.startTime),
                endTime: toDateTimeLocal(r.endTime),
                students: r.students.filter(id => ids.has(id))
            }))
            : [newRow({ examCode: defaultExamCode(cls.classCode, 0) })]);
        setVersion(exam?.updatedAt ?? null);
    }, [newRow]);

    useEffect(() => {
        service.getClassExam(classId)
            .then(res => {
                setClassInfo(res.class);
                setInvigilators(res.invigilatorOptions);
                setRoomOptions(res.roomOptions);
                applyExam(res.exam, res.class);
            })
            .catch(err => setErrors([err.response?.data?.message || 'Lỗi khi tải thông tin lớp thi']))
            .finally(() => setLoading(false));
    }, [service, classId, applyExam]);

    const students = useMemo(() => classInfo?.students || [], [classInfo]);
    const studentMap = useMemo(() => Object.fromEntries(students.map(s => [s.id, s])), [students]);
    const roomMap = useMemo(() => Object.fromEntries(roomOptions.map(r => [r._id, r])), [roomOptions]);
    const invigilatorOptions = useMemo(() => invigilators.map(u => ({
        value: u._id,
        label: `${u.name} (${u.code})${u.role === 'staff' ? ' - nhân viên' : ''}`
    })), [invigilators]);
    const unassigned = useMemo(() => {
        const assigned = new Set(rows.flatMap(r => r.students));
        return students.filter(s => !assigned.has(s.id)).sort(compareVietnameseName);
    }, [students, rows]);
    const hasLocked = rows.some(r => r.locked);
    // mọi lớp thi đều đã khóa: không còn gì để chia lại (thêm lớp thi mới cũng không chuyển được sinh viên vào)
    const allLocked = rows.length > 0 && rows.every(r => r.locked);

    const showErrors = (list) => { setSuccess(''); setErrors(list); };

    const updateRow = (index, field, value) => {
        setRows(prev => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
    };

    // đổi phòng ở bất kỳ dòng nào thì xếp lại toàn bộ sinh viên theo sức chứa mới
    const changeRoom = (index, roomId) => {
        setRows(prev => fillRooms(students, prev.map((r, i) => (i === index ? { ...r, roomId } : r)), roomMap));
    };

    const addRow = () => {
        setRows(prev => [...prev, newRow({ examCode: nextExamCode(classInfo.classCode, prev) })]);
    };

    // xóa một lớp thi rồi xếp lại sinh viên vào các lớp thi còn lại
    const removeRow = (index) => {
        setRows(prev => {
            const rest = prev.filter((_, i) => i !== index);
            return rest.length
                ? fillRooms(students, rest, roomMap)
                : [newRow({ examCode: defaultExamCode(classInfo.classCode, 0) })];
        });
    };

    // target: chỉ số lớp thi đích, 'none' = bỏ khỏi mọi lớp thi; không chuyển vào/ra lớp thi đã khóa
    const moveStudent = (studentId, target) => {
        if (target === '') return;
        setRows(prev => prev.map((r, i) => {
            if (r.locked) return r;
            const ids = r.students.filter(id => id !== studentId);
            if (String(i) === target) ids.push(studentId);
            return { ...r, students: ids };
        }));
    };

    const handleSave = async () => {
        const draftErrors = validateExamDraft(rows, unassigned.length, roomMap);
        if (draftErrors.length) return showErrors(draftErrors);

        const payload = {
            updatedAt: version,
            rooms: rows.map(r => {
                const saved = savedRooms[r.examCode];
                if (r.locked && saved) {
                    const { locked, attendanceStatus, ...original } = saved;
                    return original;
                }
                return {
                    examCode: r.examCode.trim(),
                    roomId: r.roomId,
                    startTime: fromDateTimeLocal(r.startTime),
                    endTime: fromDateTimeLocal(r.endTime),
                    invigilators: r.invigilators,
                    students: r.students
                };
            })
        };

        try {
            setSaving(true);
            const res = await service.saveClassExam(classId, payload);
            applyExam(res.exam, classInfo);
            setErrors([]);
            setSuccess(res.message);
        } catch (err) {
            showErrors(formatExamErrors(err.response?.data));
        } finally {
            setSaving(false);
        }
    };

    // đã lưu thì xóa trên server, chưa lưu thì chỉ xóa bản nháp; bảng trở về 1 dòng trống
    const handleClear = async () => {
        const message = hasSaved
            ? 'Bạn có chắc chắn muốn xóa toàn bộ danh sách lớp thi đã lưu không?'
            : 'Xóa toàn bộ danh sách lớp thi đang chia?';
        if (!window.confirm(message)) return;
        if (!hasSaved) {
            applyExam(null, classInfo);
            setErrors([]);
            return;
        }
        try {
            setSaving(true);
            const res = await service.deleteClassExam(classId, version);
            applyExam(null, classInfo);
            setErrors([]);
            setSuccess(res.message);
        } catch (err) {
            showErrors([err.response?.data?.message || 'Lỗi khi xóa danh sách lớp thi']);
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div>
                <Spinner animation="border" role="status"></Spinner>
                <span>Đang tải thông tin...</span>
            </div>
        );
    }

    return (
        <ClassDetailCard classInfo={classInfo}>
            <Container className="mt-4">
                <h5 className="fw-bold">{title}</h5>
                <div className="text-muted mb-2">
                    Lớp có {students.length} sinh viên, {rows.length} lớp thi
                    {allLocked
                        ? '. Tất cả lớp thi đã điểm danh hoặc đã thi nên bị khóa, không thể chia lại'
                        : hasLocked && '. Lớp thi đã điểm danh hoặc đã thi bị khóa, không thể sửa hay xóa'}
                </div>

                {errors.length > 0 && (
                    <Alert variant="danger" dismissible onClose={() => setErrors([])}>
                        {errors.map((e, i) => <div key={i}>{e}</div>)}
                    </Alert>
                )}
                {success && (
                    <Alert variant="success" dismissible onClose={() => setSuccess('')}>{success}</Alert>
                )}

                {readOnly && !hasSaved && <Alert variant="info">Lớp học chưa được chia lớp thi.</Alert>}

                {(!readOnly || hasSaved) && (
                    <>
                        <Table bordered hover responsive className="timetable-table">
                            <thead>
                                <tr>
                                    <th style={{ minWidth: '150px' }}>Mã lớp thi</th>
                                    <th style={{ minWidth: '220px' }}>Lớp thi</th>
                                    <th style={{ minWidth: '90px' }}>Sức chứa</th>
                                    <th style={{ minWidth: '190px' }}>Bắt đầu</th>
                                    <th style={{ minWidth: '190px' }}>Kết thúc</th>
                                    <th style={{ minWidth: '260px' }}>Cán bộ coi thi</th>
                                    <th style={{ minWidth: '130px' }}>Điểm danh</th>
                                    <th style={{ minWidth: '140px' }}>Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, index) => {
                                    const disabled = readOnly || row.locked;
                                    const room = roomMap[row.roomId];
                                    const overCapacity = room && row.students.length > room.capacity;
                                    // phòng đã tắt hoạt động chỉ còn hiện ở dòng đang dùng nó
                                    const options = roomOptions
                                        .filter(r => r.active || r._id === row.roomId)
                                        .map(r => ({ value: r._id, label: `${r.name}` }));
                                    return (
                                        <tr key={row.key}>
                                            <td>
                                                <Form.Control size="sm" value={row.examCode} disabled={disabled}
                                                    onChange={(e) => updateRow(index, 'examCode', e.target.value)} />
                                            </td>
                                            <td>
                                                <Select
                                                    {...selectProps}
                                                    placeholder="Chọn phòng thi"
                                                    options={options}
                                                    value={options.find(o => o.value === row.roomId) || null}
                                                    onChange={(option) => changeRoom(index, option?.value || '')}
                                                    isDisabled={disabled}
                                                />
                                            </td>
                                            <td className={`text-center ${overCapacity ? 'text-danger fw-bold' : ''}`}>
                                                {room ? `${row.students.length}/${room.capacity}` : '-'}
                                            </td>
                                            <td>
                                                <Form.Control size="sm" type="datetime-local" value={row.startTime} disabled={disabled}
                                                    onChange={(e) => updateRow(index, 'startTime', e.target.value)} />
                                            </td>
                                            <td>
                                                <Form.Control size="sm" type="datetime-local" value={row.endTime} disabled={disabled}
                                                    onChange={(e) => updateRow(index, 'endTime', e.target.value)} />
                                            </td>
                                            <td>
                                                <Select
                                                    {...selectProps}
                                                    isMulti
                                                    placeholder="Chọn cán bộ coi thi"
                                                    options={invigilatorOptions}
                                                    value={invigilatorOptions.filter(o => row.invigilators.includes(o.value))}
                                                    onChange={(selected) => updateRow(index, 'invigilators', selected.map(o => o.value))}
                                                    isDisabled={disabled}
                                                />
                                            </td>
                                            {/* trạng thái điểm danh chỉ có ở lớp thi đã lưu */}
                                            <td className="text-center">
                                                {savedRooms[row.examCode]
                                                    ? <AttendanceStatusBadge status={savedRooms[row.examCode].attendanceStatus} />
                                                    : '-'}
                                            </td>
                                            <td>
                                                <div className="action-icons">
                                                    <Button variant="link" className="icon-btn info" title="Danh sách sinh viên"
                                                        disabled={!row.roomId || !row.startTime || !row.endTime}
                                                        onClick={() => setInfoIndex(index)}>
                                                        <InfoCircle />
                                                    </Button>
                                                    <Button variant="link" className="icon-btn edit" title="Điểm danh"
                                                        disabled={!savedRooms[row.examCode]}
                                                        onClick={() => navigate(attendancePath(classId, row.examCode))}>
                                                        <CalendarCheck />
                                                    </Button>
                                                    {!readOnly && (
                                                        <Button variant="link" className="icon-btn delete" title="Xóa lớp thi"
                                                            disabled={row.locked} onClick={() => removeRow(index)}>
                                                            <Trash3 />
                                                        </Button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </Table>
                        {!readOnly && (
                            <Button variant="outline-dark" onClick={addRow} disabled={saving || allLocked}>Thêm phòng thi</Button>
                        )}
                    </>
                )}

                {unassigned.length > 0 && (!readOnly || hasSaved) && (
                    <Card className="mt-4" border="warning">
                        <Card.Header className="fw-bold">Chưa xếp lớp thi ({unassigned.length} sinh viên)</Card.Header>
                        <Card.Body>
                            <Table bordered hover responsive size="sm" className="mb-0">
                                <thead>
                                    <tr>
                                        <th style={{ width: '60px' }}>STT</th>
                                        <th>Tên sinh viên</th>
                                        <th>Mã sinh viên</th>
                                        {!readOnly && <th style={{ width: '260px' }}>Xếp vào lớp thi</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {unassigned.map((student, i) => (
                                        <tr key={student.id}>
                                            <td className="text-center">{i + 1}</td>
                                            <td>{student.name}</td>
                                            <td className="text-center">{student.code}</td>
                                            {!readOnly && (
                                                <td>
                                                    <Form.Select size="sm" value="" onChange={(e) => moveStudent(student.id, e.target.value)}>
                                                        <option value="">-- Chọn --</option>
                                                        {rows.map((r, j) => !r.locked && (
                                                            <option key={r.key} value={j}>Lớp thi {j + 1}{r.examCode ? ` (${r.examCode})` : ''}</option>
                                                        ))}
                                                    </Form.Select>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </Card.Body>
                    </Card>
                )}

                <div className="d-flex gap-2 mt-4">
                    <Button variant="outline-dark" onClick={() => navigate(backPath(classId))}>Quay lại</Button>
                    {!readOnly && (
                        <div className="ms-auto d-flex gap-2">
                            <Button variant="outline-danger" onClick={handleClear} disabled={saving || hasLocked}>Xóa danh sách</Button>
                            <Button variant="dark" onClick={handleSave} disabled={saving || allLocked}>
                                {saving ? 'Đang lưu...' : 'Lưu'}
                            </Button>
                        </div>
                    )}
                </div>
            </Container>

            <ExamRoomStudentModal
                show={infoIndex !== null}
                onHide={() => setInfoIndex(null)}
                index={infoIndex}
                rows={rows}
                studentMap={studentMap}
                roomMap={roomMap}
                readOnly={readOnly || !!rows[infoIndex]?.locked}
                onMoveStudent={moveStudent}
            />
        </ClassDetailCard>
    );
}

export default ExamRoomPage;
