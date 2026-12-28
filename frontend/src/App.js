import { Routes, Route } from 'react-router-dom';
import RoleRoute from './routes/RoleRoute';
import Intro from './pages/Intro';
import Login from './pages/Login';
import Register from './pages/Register';

import Main from './pages/Main';
import Footer from './components/Footer';
import Header from './components/Header';

import MainLayout from './layouts/MainLayout';
import PlaceholderPage from './pages/PlaceholderPage';
import TimetablePage from './pages/TimetablePage';
import UserProfilePage from './pages/UserProfilePage';
import AttendancePage from './pages/AttendancePage';
import UserManagePage from './pages/UserManagePage';
import ClassManagePage from './pages/ClassManagePage';
import ProjectManagePage from './pages/ProjectManagePage';
import ProjectDetailPage from './pages/ProjectDetailPage';
import StudentProjectPage from './pages/StudentProjectPage';
import AdminAttendancePage from './pages/AdminAttendancePage';
import AttendanceVerifyPage from './pages/AttendanceVerifyPage';
import ExamRoomPage from './pages/ExamRoomPage';
import ExamSchedulePage from './pages/ExamSchedulePage';
import ExamAttendancePage from './pages/ExamAttendancePage';
import ExamAttendanceReportPage from './pages/ExamAttendanceReportPage';
import InvigilationPage from './pages/InvigilationPage';
import RoomManagePage from './pages/RoomManagePage';

// các trang chưa phát triển
const scholarshipPage = <PlaceholderPage title="Trang học bổng" description="bạn đang ở trang học bổng." />;
const supportPage = <PlaceholderPage title="Hỗ trợ sinh viên" description="bạn đang ở trang hỗ trợ." />;
const contactPage = <PlaceholderPage title="Liên hệ" description="bạn đang ở trang liên hệ." />;
const settingPage = <PlaceholderPage title="Trang cài đặt" description="bạn đang ở trang cài đặt." />;
const scholarshipManagePage = <PlaceholderPage title="Trang quản lý học bổng" description="bạn đã đăng nhập thành công." />;

function App() {
  return (
    <div className='d-flex flex-column min-vh-100'>
      <div className='header-container'>
        <Header />
      </div>

      <main>
        <Routes>
          <Route path="/" element={<Intro />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          {/* link trong mã QR điểm danh, trang tự xử lý trường hợp không phải sinh viên */}
          <Route path="/attendance/verify" element={<RoleRoute allowedRoles={['student', 'teacher', 'admin', 'academic_affair', 'staff']}><AttendanceVerifyPage /></RoleRoute>} />
          {/* student */}
          <Route path='/student' element={<RoleRoute allowedRoles={['student']}><MainLayout /></RoleRoute>}>
            <Route index element={<Main />} />
            <Route path='study' element={<TimetablePage role="student" />} />
            <Route path='exam' element={<ExamSchedulePage />} />
            <Route path='project' element={<StudentProjectPage />} />
            <Route path='scholarship' element={scholarshipPage} />
            <Route path='support' element={supportPage} />
            <Route path='contact' element={contactPage} />
            <Route path='profile' element={<UserProfilePage />} />
            <Route path='setting' element={settingPage} />
          </Route>

          {/* teacher */}
          <Route path='/teacher' element={<RoleRoute allowedRoles={['teacher']}><MainLayout /></RoleRoute>}>
            <Route index element={<Main />} />
            <Route path='teaching' element={<TimetablePage role="teacher" />} />
            <Route path="teaching/attendance/:classId" element={<AttendancePage />} />
            <Route path="teaching/exam/:classId" element={<ExamRoomPage role="teacher" />} />
            <Route path='invigilation' element={<InvigilationPage role="teacher" />} />
            <Route path='invigilation/:classId/:examCode' element={<ExamAttendancePage role="teacher" />} />
            <Route path='project' element={<ProjectManagePage key="teacher" role="teacher" />} />
            <Route path='project/:projectId' element={<ProjectDetailPage role="teacher" />} />
            <Route path='support' element={supportPage} />
            <Route path='contact' element={contactPage} />
            <Route path='profile' element={<UserProfilePage />} />
            <Route path='setting' element={settingPage} />
          </Route>

          {/* nhân viên: hiện chỉ có coi thi, dùng chung trang coi thi với giảng viên */}
          <Route path='/staff' element={<RoleRoute allowedRoles={['staff']}><MainLayout /></RoleRoute>}>
            <Route index element={<Main />} />
            <Route path='invigilation' element={<InvigilationPage role="staff" />} />
            <Route path='invigilation/:classId/:examCode' element={<ExamAttendancePage role="staff" />} />
            <Route path='profile' element={<UserProfilePage />} />
            <Route path='setting' element={settingPage} />
          </Route>

          {/* admin */}
          <Route path='/admin' element={<RoleRoute allowedRoles={['admin']}><MainLayout /></RoleRoute>} >
            <Route index element={<Main />} />
            {/* key theo role để reset state (trang, tìm kiếm) khi chuyển giữa các trang quản lý */}
            <Route path='student' element={<UserManagePage key="student" role="student" />} />
            <Route path='teacher' element={<UserManagePage key="teacher" role="teacher" />} />
            <Route path='staff' element={<UserManagePage key="staff" role="staff" />} />
            <Route path='academic-affair' element={<UserManagePage key="academic_affair" role="academic_affair" />} />
            <Route path='class' element={<ClassManagePage />} />
            <Route path='room' element={<RoomManagePage />} />
            <Route path="class/:classId" element={<AdminAttendancePage />} />
            <Route path="class/:classId/exam" element={<ExamRoomPage role="admin" />} />
            <Route path="class/:classId/exam/:examCode" element={<ExamAttendancePage role="admin" />} />
            <Route path='report' element={<ExamAttendanceReportPage />} />
            <Route path='project' element={<ProjectManagePage key="admin" role="admin" />} />
            <Route path='project/:projectId' element={<ProjectDetailPage role="admin" />} />
            <Route path='scholarship' element={scholarshipManagePage} />
            <Route path='profile' element={<UserProfilePage />} />
            <Route path='setting' element={settingPage} />
          </Route>

          {/* giáo vụ: dùng chung các trang quản lý của admin, điểm danh chỉ xem (hậu kiểm) */}
          <Route path='/academic-affair' element={<RoleRoute allowedRoles={['academic_affair']}><MainLayout /></RoleRoute>} >
            <Route index element={<Main />} />
            <Route path='student' element={<UserManagePage key="student" role="student" />} />
            <Route path='teacher' element={<UserManagePage key="teacher" role="teacher" />} />
            <Route path='staff' element={<UserManagePage key="staff" role="staff" />} />
            <Route path='class' element={<ClassManagePage />} />
            <Route path="class/:classId" element={<AdminAttendancePage />} />
            <Route path="class/:classId/exam" element={<ExamRoomPage role="academic_affair" />} />
            <Route path="class/:classId/exam/:examCode" element={<ExamAttendancePage role="academic_affair" />} />
            <Route path='report' element={<ExamAttendanceReportPage />} />
            <Route path='room' element={<RoomManagePage />} />
            {/* chỉ quản lý lớp đồ án, không có trang đề tài / chấm điểm */}
            <Route path='project' element={<ProjectManagePage key="academic_affair" role="academic_affair" />} />
            <Route path='profile' element={<UserProfilePage />} />
            <Route path='setting' element={settingPage} />
          </Route>

        </Routes>
      </main>
      <Footer />
    </div>
  );
}

export default App;
