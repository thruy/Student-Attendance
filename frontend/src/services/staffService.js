import createInvigilationService from "./invigilationService";
const API_URL = 'http://localhost:8000/api/staffs';

// nhân viên hiện chỉ có chức năng coi thi
const staffService = createInvigilationService(API_URL);
export default staffService;
