import axios from "axios";

// các API lớp đồ án dùng chung giữa admin và giảng viên (cùng đường dẫn, khác tiền tố role)
// giảng viên chỉ thấy / thao tác trên lớp đồ án mình phụ trách
const createProjectService = (API_URL) => {
    const getAllProjects = async ({ page, limit, search, semester }) => {
        const res = await axios.get(`${API_URL}/projects`, { params: { page, limit, search, semester }, withCredentials: true });
        return res.data;
    };

    // { page, limit }: chỉ lấy sinh viên của một trang (kèm pagination), bỏ trống thì lấy cả lớp (pagination = null)
    // sinh viên xếp theo tên kiểu Việt Nam; studentCount / submittedCount / gradedCount tính trên cả lớp
    const getProjectDetail = async (projectId, { page, limit } = {}) => {
        const res = await axios.get(`${API_URL}/projects/${projectId}`, { params: { page, limit }, withCredentials: true });
        return res.data;
    };

    // file: File PDF, nộp thay sinh viên
    const uploadReport = async (projectId, studentId, file) => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await axios.put(`${API_URL}/projects/${projectId}/students/${studentId}/report`, formData, { withCredentials: true });
        return res.data;
    };

    // dùng trực tiếp trong <a href>, cookie đăng nhập được gửi kèm; version (submittedAt) để không dùng bản cũ trong cache
    const reportUrl = (projectId, studentId, version) =>
        `${API_URL}/projects/${projectId}/students/${studentId}/report${version ? `?v=${encodeURIComponent(version)}` : ''}`;

    // { score: số 0-10 hoặc null (bỏ điểm), comment }
    const gradeStudent = async (projectId, studentId, data) => {
        const res = await axios.put(`${API_URL}/projects/${projectId}/students/${studentId}/grade`, data, { withCredentials: true });
        return res.data;
    };

    const updateTitleForStudent = async (projectId, studentId, title) => {
        const res = await axios.put(`${API_URL}/projects/${projectId}/students/${studentId}/title`, { title }, { withCredentials: true });
        return res.data;
    };

    return { getAllProjects, getProjectDetail, uploadReport, reportUrl, gradeStudent, updateTitleForStudent };
};

export default createProjectService;
