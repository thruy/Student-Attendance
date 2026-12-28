import axios from "axios";
import createManageService from "./manageService";
import createProjectService from "./projectService";
const API_URL = 'http://localhost:8000/api/admin';

//class attendance
const saveAttendance = async ({ classId, date, type, records }) => {
    const res = await axios.post(`${API_URL}/classes/${classId}/attendance`, { classId, date, type, records }, { withCredentials: true });
    return res.data;
};

const deleteAttendance = async (classId, date) => {
    const res = await axios.delete(`${API_URL}/classes/${classId}/attendance/${date}`, { withCredentials: true });
    return res.data;
};

//academic affair, chỉ admin quản lý
const getAllAcademicAffair = async ({ page, limit, search }) => {
    const res = await axios.get(`${API_URL}/academic-affairs`, { params: { page, limit, search }, withCredentials: true });
    return res.data;
};

const getAcademicAffairDetail = async (id) => {
    const res = await axios.get(`${API_URL}/academic-affairs/${id}`, { withCredentials: true });
    return res.data;
};

const createAcademicAffair = async (payload) => {
    const res = await axios.post(`${API_URL}/academic-affairs`, payload, { withCredentials: true });
    return res.data;
};

const updateAcademicAffair = async (id, payload) => {
    const res = await axios.put(`${API_URL}/academic-affairs/${id}`, payload, { withCredentials: true });
    return res.data;
};

const resetAcademicAffairPassword = async (id) => {
    const res = await axios.put(`${API_URL}/academic-affairs/${id}/reset-password`, {}, { withCredentials: true });
    return res.data;
};

const deleteAcademicAffair = async (id) => {
    const res = await axios.delete(`${API_URL}/academic-affairs/${id}`, { withCredentials: true });
    return res.data;
};

//exam attendance
const examRoomUrl = (classId, examCode) => `${API_URL}/classes/${classId}/exam/rooms/${encodeURIComponent(examCode)}`;

const saveExamRoomAttendance = async (classId, examCode, records) => {
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/attendance`, { records }, { withCredentials: true });
    return res.data;
};

const deleteExamRoomAttendance = async (classId, examCode) => {
    const res = await axios.delete(`${examRoomUrl(classId, examCode)}/attendance`, { withCredentials: true });
    return res.data;
};

const finalizeExamAttendance = async (classId, examCode) => {
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/attendance/finalize`, {}, { withCredentials: true });
    return res.data;
};

// mở chốt điểm danh lớp thi, bắt buộc lý do (chỉ admin)
const unfinalizeExamAttendance = async (classId, examCode, reason) => {
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/attendance/unfinalize`, { reason }, { withCredentials: true });
    return res.data;
};

const startExamQrSession = async (classId, examCode, { duration, lat, lng, accuracy }) => {
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/qr-session`, { duration, lat, lng, accuracy }, { withCredentials: true });
    return res.data;
};

const endExamQrSession = async (classId, examCode) => {
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/qr-session/end`, {}, { withCredentials: true });
    return res.data;
};

// photo: Blob JPEG chụp từ camera
const faceCheckIn = async (classId, examCode, photo) => {
    const formData = new FormData();
    formData.append('photo', photo, 'frame.jpg');
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/face-checkin`, formData, { withCredentials: true });
    return res.data;
};

const adminService = {
    // sinh viên, giảng viên, nhân viên, lớp học, lớp thi, phòng thi, lớp đồ án: dùng chung với giáo vụ
    ...createManageService(API_URL),
    getAllAcademicAffair, getAcademicAffairDetail, createAcademicAffair, updateAcademicAffair,
    resetAcademicAffairPassword, deleteAcademicAffair,

    saveAttendance, deleteAttendance,
    saveExamRoomAttendance, deleteExamRoomAttendance, startExamQrSession, endExamQrSession, faceCheckIn,
    finalizeExamAttendance, unfinalizeExamAttendance,

    // đề tài, chấm điểm, báo cáo đồ án (giáo vụ không có)
    ...createProjectService(API_URL)
};
export default adminService;
