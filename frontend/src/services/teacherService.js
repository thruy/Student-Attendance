import axios from "axios";
import createInvigilationService from "./invigilationService";
import createProjectService from "./projectService";
const API_URL = 'http://localhost:8000/api/teachers';

const getTeacherTimetable = async () => {
    const response = await axios.get(`${API_URL}/timetable`, { withCredentials: true });
    return response.data;
}

// { page, limit }: chỉ lấy sinh viên của một trang (kèm pagination), bỏ trống thì lấy cả lớp
const getAttendancePageData = async (classId, { page, limit } = {}) => {
    const response = await axios.get(`${API_URL}/timetable/${classId}/attendance`, { params: { page, limit }, withCredentials: true });
    return response.data;
}

const saveAttendance = async ({ classId, date, type, records }) => {
    const response = await axios.post(`${API_URL}/timetable/attendance/save`, { classId, date, type, records }, { withCredentials: true });
    return response.data;
}

const startQrSession = async (classId, { date, duration, lat, lng, accuracy }) => {
    const response = await axios.post(`${API_URL}/timetable/${classId}/qr-session`, { date, duration, lat, lng, accuracy }, { withCredentials: true });
    return response.data;
}

const endQrSession = async (classId) => {
    const response = await axios.post(`${API_URL}/timetable/${classId}/qr-session/end`, {}, { withCredentials: true });
    return response.data;
}

// giảng viên chỉ xem danh sách lớp thi, không chia lớp thi
const getClassExam = async (classId) => {
    const response = await axios.get(`${API_URL}/timetable/${classId}/exam`, { withCredentials: true });
    return response.data;
}

const teacherService = {
    getTeacherTimetable, getAttendancePageData, saveAttendance, startQrSession, endQrSession,
    getClassExam,
    // coi thi
    ...createInvigilationService(API_URL),
    // lớp đồ án mình phụ trách
    ...createProjectService(API_URL)
};
export default teacherService;