import axios from "axios";
import createManageService from "./manageService";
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

const getExamRoomAttendance = async (classId, examCode) => {
    const res = await axios.get(`${examRoomUrl(classId, examCode)}/attendance`, { withCredentials: true });
    return res.data;
};

const saveExamRoomAttendance = async (classId, examCode, records) => {
    const res = await axios.post(`${examRoomUrl(classId, examCode)}/attendance`, { records }, { withCredentials: true });
    return res.data;
};

const deleteExamRoomAttendance = async (classId, examCode) => {
    const res = await axios.delete(`${examRoomUrl(classId, examCode)}/attendance`, { withCredentials: true });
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

//projects
const createProject = async (data) => {
    const response = await axios.post(`${API_URL}/projects`, data, { withCredentials: true });
    return response.data;
};

const getStudentsForProjectModal = async (search = '') => {
    const res = await axios.get(`${API_URL}/projects/students/all`, { params: { search }, withCredentials: true });
    return res.data;
};

const getTeachersForProjectModal = async (search = '') => {
    const res = await axios.get(`${API_URL}/projects/teachers/all`, { params: { search }, withCredentials: true });
    return res.data;
};

const addStudentToProject = async (projectId, studentId) => {
    const response = await axios.post(`${API_URL}/projects/${projectId}/students`, { studentId }, { withCredentials: true });
    return response.data;
};

const removeStudentFromProject = async (projectId, studentId) => {
    const response = await axios.delete(`${API_URL}/projects/${projectId}/students/${studentId}`, { withCredentials: true });
    return response.data;
};

const getAllProjects = async ({ page, limit, search, semester }) => {
    const res = await axios.get(`${API_URL}/projects`, { params: { page, limit, search, semester }, withCredentials: true });
    return res.data;
};

const getProjectDetail = async (projectId) => {
    const res = await axios.get(`${API_URL}/projects/${projectId}`, { withCredentials: true });
    return res.data;
};

const updateProjectInfo = async (projectId, payload) => {
    const res = await axios.put(`${API_URL}/projects/${projectId}`, payload, { withCredentials: true });
    return res.data;
};

const uploadReport = async (projectId, studentId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await axios.put(
        `${API_URL}/projects/${projectId}/students/${studentId}/report`,
        formData,
        { withCredentials: true, headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
};

const gradeStudent = async (projectId, studentId, data) => {
    const response = await axios.put(`${API_URL}/projects/${projectId}/students/${studentId}/grade`, data, { withCredentials: true });
    return response.data;
};

const updateTitleForStudent = async (projectId, studentId, title) => {
    const response = await axios.put(`${API_URL}/projects/${projectId}/students/${studentId}/title`, { title }, { withCredentials: true });
    return response.data;
};

const deleteProject = async (projectId) => {
    const response = await axios.delete(`${API_URL}/projects/${projectId}`, { withCredentials: true });
    return response.data;
};

const adminService = {
    // sinh viên, giảng viên, lớp học, lớp thi, phòng thi: dùng chung với giáo vụ
    ...createManageService(API_URL),
    getAllAcademicAffair, getAcademicAffairDetail, createAcademicAffair, updateAcademicAffair,
    resetAcademicAffairPassword, deleteAcademicAffair,

    saveAttendance, deleteAttendance,
    getExamRoomAttendance, saveExamRoomAttendance, deleteExamRoomAttendance, startExamQrSession, endExamQrSession, faceCheckIn,

    getAllProjects, getProjectDetail, createProject, updateProjectInfo, deleteProject,
    getStudentsForProjectModal, getTeachersForProjectModal, addStudentToProject, removeStudentFromProject,
    uploadReport, gradeStudent, updateTitleForStudent
};
export default adminService;
