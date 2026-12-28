import { Table } from "react-bootstrap";
import { formatDateTime } from "../utils/exam";

const ROLE_LABELS = { admin: 'admin', teacher: 'giảng viên', staff: 'nhân viên' };

const actorLabel = (by) => {
    if (!by) return 'Hệ thống (tự chốt khi hết ngày thi)';
    const role = ROLE_LABELS[by.role];
    return role ? `${by.name} (${role})` : by.name;
};

// lịch sử chốt / mở chốt điểm danh của một lớp thi (cũ -> mới), phục vụ hậu kiểm
function ExamFinalizeHistory({ history }) {
    if (!history?.length) return null;
    return (
        <div className="mt-4">
            <h6>Lịch sử chốt điểm danh</h6>
            <Table bordered size="sm" responsive>
                <thead>
                    <tr>
                        <th>Thời gian</th>
                        <th>Thao tác</th>
                        <th>Người thực hiện</th>
                        <th>Lý do</th>
                    </tr>
                </thead>
                <tbody>
                    {history.map((h, index) => (
                        <tr key={index}>
                            <td>{formatDateTime(h.at)}</td>
                            <td>{h.action === 'finalize' ? 'Chốt' : 'Mở chốt'}</td>
                            <td>{actorLabel(h.by)}</td>
                            <td>{h.reason || ''}</td>
                        </tr>
                    ))}
                </tbody>
            </Table>
        </div>
    );
}

export default ExamFinalizeHistory;
