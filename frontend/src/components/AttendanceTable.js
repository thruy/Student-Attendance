import { Table } from "react-bootstrap";
import { CheckCircleFill, XCircleFill } from 'react-bootstrap-icons';
import '../pages/timetable.css';

// bảng tổng hợp điểm danh: mỗi hàng một sinh viên, mỗi cột một ngày
// startIndex: số thứ tự bắt đầu khi students chỉ là một trang (STT = startIndex + index + 1)
function AttendanceTable({ students, attendanceDates, attendanceMap, startIndex = 0 }) {
    return (
        <Table bordered hover responsive className="timetable-table">
            <thead>
                <tr>
                    <th>STT</th>
                    <th>Họ tên</th>
                    <th>MSSV</th>
                    {attendanceDates.map(date => (
                        <th key={date}>{date}</th>
                    ))}
                </tr>
            </thead>

            <tbody>
                {students.map((student, index) => (
                    <tr key={student.id}>
                        <td>{startIndex + index + 1}</td>
                        <td>{student.name}</td>
                        <td className="text-center">{student.code}</td>
                        {attendanceDates.map(date => (
                            <td key={date} className="text-center">
                                {attendanceMap[date]?.recordMap?.[student.id] === "yes" && <CheckCircleFill size={18} className="att-yes" />}
                                {attendanceMap[date]?.recordMap?.[student.id] === "no" && <XCircleFill size={18} className="att-no" />}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </Table>
    );
}

export default AttendanceTable;
