import { Badge } from "react-bootstrap";
import { ATTENDANCE_STATUS } from "../utils/exam";

// nhãn trạng thái điểm danh của một lớp thi: 'none' | 'open' | 'reopened' | 'finalized'
function AttendanceStatusBadge({ status }) {
    const info = ATTENDANCE_STATUS[status];
    if (!info) return null;
    return <Badge bg={info.bg} text={info.bg === 'warning' ? 'dark' : undefined}>{info.label}</Badge>;
}

export default AttendanceStatusBadge;
