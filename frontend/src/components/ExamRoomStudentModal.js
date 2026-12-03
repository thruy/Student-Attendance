import { Badge, Button, Form, Modal, Table } from "react-bootstrap";
import { compareVietnameseName } from "../utils/exam";

// danh sách sinh viên của một lớp thi, cho chuyển sinh viên sang lớp thi khác (chưa khóa) hoặc bỏ khỏi lớp thi
// readOnly: lớp thi đã khóa hoặc người xem không có quyền sửa
function ExamRoomStudentModal({ show, onHide, index, rows, studentMap, roomMap, readOnly, onMoveStudent }) {
    const row = rows[index];
    if (!row) return null;

    const room = roomMap[row.roomId];
    const students = row.students
        .map(id => studentMap[id])
        .filter(Boolean)
        .sort(compareVietnameseName);
    const targets = rows
        .map((r, j) => ({ r, j }))
        .filter(({ r, j }) => j !== index && !r.locked);

    return (
        <Modal show={show} onHide={onHide} size="lg" centered scrollable>
            <Modal.Header closeButton>
                <Modal.Title>
                    Lớp thi {row.examCode}{room ? ` - phòng ${room.code}` : ''}
                    <Badge bg="secondary" className="ms-2 fs-6">{students.length}{room ? `/${room.capacity}` : ''} sinh viên</Badge>
                </Modal.Title>
            </Modal.Header>
            <Modal.Body>
                <Table bordered hover responsive size="sm" className="mb-0">
                    <thead>
                        <tr>
                            <th style={{ width: '60px' }}>STT</th>
                            <th>Tên sinh viên</th>
                            <th>Mã sinh viên</th>
                            {!readOnly && <th style={{ width: '260px' }}>Chuyển lớp thi</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {students.map((student, i) => (
                            <tr key={student.id}>
                                <td className="text-center">{i + 1}</td>
                                <td>{student.name}</td>
                                <td className="text-center">{student.code}</td>
                                {!readOnly && (
                                    <td>
                                        <Form.Select size="sm" value="" onChange={(e) => onMoveStudent(student.id, e.target.value)}>
                                            <option value="">-- Chọn --</option>
                                            {targets.map(({ r, j }) => (
                                                <option key={r.key} value={j}>Lớp thi {j + 1}{r.examCode ? ` (${r.examCode})` : ''}</option>
                                            ))}
                                            <option value="none">Bỏ khỏi lớp thi</option>
                                        </Form.Select>
                                    </td>
                                )}
                            </tr>
                        ))}
                        {students.length === 0 && (
                            <tr><td colSpan={readOnly ? 3 : 4} className="text-center text-muted">Chưa có sinh viên</td></tr>
                        )}
                    </tbody>
                </Table>
            </Modal.Body>
            <Modal.Footer>
                <Button variant="outline-dark" onClick={onHide}>Đóng</Button>
            </Modal.Footer>
        </Modal>
    );
}

export default ExamRoomStudentModal;
