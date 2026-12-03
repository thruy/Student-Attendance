import { useAuth } from "../context/AuthContext";
import adminService from "../services/adminService";
import academicAffairService from "../services/academicAffairService";
import { ROLE_HOME } from "../utils/role";

const SERVICES = { admin: adminService, academic_affair: academicAffairService };

// trang quản lý dùng chung giữa admin và giáo vụ: service và đường dẫn gốc theo role đang đăng nhập
// service là object cố định của module nên dùng được trong deps của useEffect/useCallback
function useManageService() {
    const { role } = useAuth();
    return {
        role,
        service: SERVICES[role] || adminService,
        basePath: ROLE_HOME[role] || ROLE_HOME.admin,
        isAdmin: role === 'admin'
    };
}

export default useManageService;
