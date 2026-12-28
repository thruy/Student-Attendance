import axios from "axios";

// các API coi thi dùng chung giữa giảng viên và nhân viên (cùng đường dẫn, khác tiền tố role)
const createInvigilationService = (API_URL) => {
    const getMyInvigilations = async () => {
        const response = await axios.get(`${API_URL}/exams`, { withCredentials: true });
        return response.data;
    };

    const examRoomUrl = (classId, examCode) => `${API_URL}/exams/${classId}/rooms/${encodeURIComponent(examCode)}`;

    const getExamRoomAttendance = async (classId, examCode) => {
        const response = await axios.get(`${examRoomUrl(classId, examCode)}/attendance`, { withCredentials: true });
        return response.data;
    };

    const saveExamRoomAttendance = async (classId, examCode, records) => {
        const response = await axios.post(`${examRoomUrl(classId, examCode)}/attendance`, { records }, { withCredentials: true });
        return response.data;
    };

    const startExamQrSession = async (classId, examCode, { duration, lat, lng, accuracy }) => {
        const response = await axios.post(`${examRoomUrl(classId, examCode)}/qr-session`, { duration, lat, lng, accuracy }, { withCredentials: true });
        return response.data;
    };

    const endExamQrSession = async (classId, examCode) => {
        const response = await axios.post(`${examRoomUrl(classId, examCode)}/qr-session/end`, {}, { withCredentials: true });
        return response.data;
    };

    // photo: Blob JPEG chụp từ camera
    const faceCheckIn = async (classId, examCode, photo) => {
        const formData = new FormData();
        formData.append('photo', photo, 'frame.jpg');
        const response = await axios.post(`${examRoomUrl(classId, examCode)}/face-checkin`, formData, { withCredentials: true });
        return response.data;
    };

    // chốt điểm danh: sinh viên chưa điểm danh thành vắng, không sửa được nữa (chỉ admin mở chốt được)
    const finalizeExamAttendance = async (classId, examCode) => {
        const response = await axios.post(`${examRoomUrl(classId, examCode)}/attendance/finalize`, {}, { withCredentials: true });
        return response.data;
    };

    return {
        getMyInvigilations, getExamRoomAttendance, saveExamRoomAttendance, startExamQrSession, endExamQrSession, faceCheckIn,
        finalizeExamAttendance
    };
};

export default createInvigilationService;
