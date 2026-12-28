import axios from "axios";
import createProjectService from "./projectService";

// các API quản lý dùng chung giữa admin và giáo vụ (cùng đường dẫn, khác tiền tố role)
const createManageService = (API_URL) => {
    //student
    const getAllStudent = async ({ page, limit, search }) => {
        const res = await axios.get(`${API_URL}/students`, { params: { page, limit, search }, withCredentials: true });
        return res.data;
    };

    const getStudentDetail = async (studentId) => {
        const res = await axios.get(`${API_URL}/students/${studentId}`, { withCredentials: true });
        return res.data;
    };

    const createStudent = async (payload) => {
        const res = await axios.post(`${API_URL}/students`, payload, { withCredentials: true });
        return res.data;
    };

    // rows: [{ name, code, email, gender, dob }], dryRun = true: chỉ kiểm tra, không thêm
    const importStudents = async (rows, dryRun) => {
        const res = await axios.post(`${API_URL}/students/import`, { rows, dryRun }, { withCredentials: true });
        return res.data;
    };

    const updateStudent = async (studentId, payload) => {
        const res = await axios.put(`${API_URL}/students/${studentId}`, payload, { withCredentials: true });
        return res.data;
    };

    const resetStudentPassword = async (studentId) => {
        const res = await axios.put(`${API_URL}/students/${studentId}/reset-password`, {}, { withCredentials: true });
        return res.data;
    };

    const deleteStudent = async (studentId) => {
        const res = await axios.delete(`${API_URL}/students/${studentId}`, { withCredentials: true });
        return res.data;
    };

    //teacher
    const getAllTeacher = async ({ page, limit, search }) => {
        const res = await axios.get(`${API_URL}/teachers`, { params: { page, limit, search }, withCredentials: true });
        return res.data;
    };

    const getTeacherDetail = async (teacherId) => {
        const res = await axios.get(`${API_URL}/teachers/${teacherId}`, { withCredentials: true });
        return res.data;
    };

    const createTeacher = async (payload) => {
        const res = await axios.post(`${API_URL}/teachers`, payload, { withCredentials: true });
        return res.data;
    };

    const importTeachers = async (rows, dryRun) => {
        const res = await axios.post(`${API_URL}/teachers/import`, { rows, dryRun }, { withCredentials: true });
        return res.data;
    };

    const updateTeacher = async (teacherId, payload) => {
        const res = await axios.put(`${API_URL}/teachers/${teacherId}`, payload, { withCredentials: true });
        return res.data;
    };

    const resetTeacherPassword = async (teacherId) => {
        const res = await axios.put(`${API_URL}/teachers/${teacherId}/reset-password`, {}, { withCredentials: true });
        return res.data;
    };

    const deleteTeacher = async (teacherId) => {
        const res = await axios.delete(`${API_URL}/teachers/${teacherId}`, { withCredentials: true });
        return res.data;
    };

    //staff (nhân viên)
    const getAllStaff = async ({ page, limit, search }) => {
        const res = await axios.get(`${API_URL}/staffs`, { params: { page, limit, search }, withCredentials: true });
        return res.data;
    };

    const getStaffDetail = async (staffId) => {
        const res = await axios.get(`${API_URL}/staffs/${staffId}`, { withCredentials: true });
        return res.data;
    };

    const createStaff = async (payload) => {
        const res = await axios.post(`${API_URL}/staffs`, payload, { withCredentials: true });
        return res.data;
    };

    const importStaffs = async (rows, dryRun) => {
        const res = await axios.post(`${API_URL}/staffs/import`, { rows, dryRun }, { withCredentials: true });
        return res.data;
    };

    const updateStaff = async (staffId, payload) => {
        const res = await axios.put(`${API_URL}/staffs/${staffId}`, payload, { withCredentials: true });
        return res.data;
    };

    const resetStaffPassword = async (staffId) => {
        const res = await axios.put(`${API_URL}/staffs/${staffId}/reset-password`, {}, { withCredentials: true });
        return res.data;
    };

    const deleteStaff = async (staffId) => {
        const res = await axios.delete(`${API_URL}/staffs/${staffId}`, { withCredentials: true });
        return res.data;
    };

    //student face
    // dùng trực tiếp trong <img src>, cookie đăng nhập được gửi kèm
    const studentFacePhotoUrl = (studentId, version) =>
        `${API_URL}/students/${studentId}/face/photo${version ? `?v=${encodeURIComponent(version)}` : ''}`;

    const deleteStudentFace = async (studentId) => {
        const res = await axios.delete(`${API_URL}/students/${studentId}/face`, { withCredentials: true });
        return res.data;
    };

    //class
    const getAllClasses = async ({ page, limit, search, semester }) => {
        const res = await axios.get(`${API_URL}/classes`, { params: { page, limit, search, semester }, withCredentials: true });
        return res.data;
    };

    // { class, pagination, attendances, qrSession }; giáo vụ chỉ xem: attendances không có qrToken, qrSession = null
    // { page, limit }: chỉ lấy sinh viên của một trang, bỏ trống thì lấy cả lớp (pagination = null)
    const getClassDetail = async (classId, { page, limit } = {}) => {
        const res = await axios.get(`${API_URL}/classes/${classId}`, { params: { page, limit }, withCredentials: true });
        return res.data;
    };

    // điểm danh một lớp thi; giáo vụ chỉ xem (permissions đều false, không có mã QR)
    const getExamRoomAttendance = async (classId, examCode) => {
        const res = await axios.get(`${API_URL}/classes/${classId}/exam/rooms/${encodeURIComponent(examCode)}/attendance`, { withCredentials: true });
        return res.data;
    };

    // báo cáo hậu kiểm điểm danh thi của một học kỳ: { summary, rooms, absentStudents, warnings, rules }
    const getExamAttendanceReport = async (semester) => {
        const res = await axios.get(`${API_URL}/reports/exam-attendance`, { params: { semester }, withCredentials: true });
        return res.data;
    };

    const createClass = async (payload) => {
        const res = await axios.post(`${API_URL}/classes`, payload, { withCredentials: true });
        return res.data;
    };

    const updateClass = async (classId, payload) => {
        const res = await axios.put(`${API_URL}/classes/${classId}`, payload, { withCredentials: true });
        return res.data;
    };

    const deleteClass = async (classId) => {
        const res = await axios.delete(`${API_URL}/classes/${classId}`, { withCredentials: true });
        return res.data;
    };

    const getStudentsForClassModal = async (search = '') => {
        const res = await axios.get(`${API_URL}/classes/students/all`, { params: { search }, withCredentials: true });
        return res.data;
    };

    const addStudentsToClass = async (classId, studentIds) => {
        const res = await axios.post(`${API_URL}/classes/${classId}/students`, { studentIds }, { withCredentials: true });
        return res.data;
    };

    const removeStudentFromClass = async (classId, studentId) => {
        const res = await axios.delete(`${API_URL}/classes/${classId}/students/${studentId}`, { withCredentials: true });
        return res.data;
    };

    //exam
    const getClassExam = async (classId) => {
        const res = await axios.get(`${API_URL}/classes/${classId}/exam`, { withCredentials: true });
        return res.data;
    };

    const saveClassExam = async (classId, payload) => {
        const res = await axios.put(`${API_URL}/classes/${classId}/exam`, payload, { withCredentials: true });
        return res.data;
    };

    // updatedAt: phiên bản của bản đã tải, backend từ chối (409) nếu đã có người khác lưu
    const deleteClassExam = async (classId, updatedAt) => {
        const res = await axios.delete(`${API_URL}/classes/${classId}/exam`, { params: { updatedAt }, withCredentials: true });
        return res.data;
    };

    //exam room (phòng thi)
    const getRooms = async ({ page, limit, search, active, building }) => {
        const res = await axios.get(`${API_URL}/rooms`, { params: { page, limit, search, active, building }, withCredentials: true });
        return res.data;
    };

    const getRoomDetail = async (roomId, semester) => {
        const res = await axios.get(`${API_URL}/rooms/${roomId}`, { params: { semester }, withCredentials: true });
        return res.data;
    };

    const createRoom = async (payload) => {
        const res = await axios.post(`${API_URL}/rooms`, payload, { withCredentials: true });
        return res.data;
    };

    const updateRoom = async (roomId, payload) => {
        const res = await axios.put(`${API_URL}/rooms/${roomId}`, payload, { withCredentials: true });
        return res.data;
    };

    const deleteRoom = async (roomId) => {
        const res = await axios.delete(`${API_URL}/rooms/${roomId}`, { withCredentials: true });
        return res.data;
    };

    //project (lớp đồ án): thông tin lớp + danh sách sinh viên; đề tài / điểm / báo cáo chỉ admin có (projectService)
    // giáo vụ: danh sách không có số đã nộp / đã chấm, chi tiết chỉ có thông tin sinh viên
    const { getAllProjects, getProjectDetail } = createProjectService(API_URL);

    const createProject = async (payload) => {
        const res = await axios.post(`${API_URL}/projects`, payload, { withCredentials: true });
        return res.data;
    };

    const updateProjectInfo = async (projectId, payload) => {
        const res = await axios.put(`${API_URL}/projects/${projectId}`, payload, { withCredentials: true });
        return res.data;
    };

    const deleteProject = async (projectId) => {
        const res = await axios.delete(`${API_URL}/projects/${projectId}`, { withCredentials: true });
        return res.data;
    };

    const getStudentsForProjectModal = async (search = '') => {
        const res = await axios.get(`${API_URL}/projects/students/all`, { params: { search }, withCredentials: true });
        return res.data;
    };

    const getTeachersForProjectModal = async (search = '') => {
        const res = await axios.get(`${API_URL}/projects/teachers/all`, { params: { search }, withCredentials: true });
        return res.data;
    };

    const addStudentsToProject = async (projectId, studentIds) => {
        const res = await axios.post(`${API_URL}/projects/${projectId}/students`, { studentIds }, { withCredentials: true });
        return res.data;
    };

    const removeStudentFromProject = async (projectId, studentId) => {
        const res = await axios.delete(`${API_URL}/projects/${projectId}/students/${studentId}`, { withCredentials: true });
        return res.data;
    };

    return {
        getAllStudent, getStudentDetail, updateStudent, resetStudentPassword, createStudent, importStudents, deleteStudent,
        getAllTeacher, getTeacherDetail, updateTeacher, resetTeacherPassword, createTeacher, importTeachers, deleteTeacher,
        getAllStaff, getStaffDetail, updateStaff, resetStaffPassword, createStaff, importStaffs, deleteStaff,
        studentFacePhotoUrl, deleteStudentFace,

        getAllClasses, getClassDetail, createClass, updateClass, deleteClass,
        getStudentsForClassModal, addStudentsToClass, removeStudentFromClass,
        getClassExam, saveClassExam, deleteClassExam, getExamRoomAttendance, getExamAttendanceReport,

        getRooms, getRoomDetail, createRoom, updateRoom, deleteRoom,

        getAllProjects, getProjectDetail, createProject, updateProjectInfo, deleteProject,
        getStudentsForProjectModal, getTeachersForProjectModal, addStudentsToProject, removeStudentFromProject
    };
};

export default createManageService;
