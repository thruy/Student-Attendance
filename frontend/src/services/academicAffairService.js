import createManageService from "./manageService";
const API_URL = 'http://localhost:8000/api/academic-affairs';

// giáo vụ chỉ có các API quản lý dùng chung với admin, không có điểm danh / đồ án
const academicAffairService = createManageService(API_URL);
export default academicAffairService;
