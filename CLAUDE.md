# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Student attendance / class management web app for HUST (Đại học Bách Khoa Hà Nội). Two independent npm projects, no monorepo tooling:

- `backend/` — Express 5 + Mongoose (CommonJS), REST API on port 8000
- `frontend/` — Create React App (React 19, react-router-dom 7, react-bootstrap, axios), port 3000
- `face-service/` — tiny Flask service wrapping the deepface library (Docker, `docker-compose.yml` at repo root), only used for face check-in

UI text, API error messages, and code comments are in Vietnamese — keep new ones consistent with that.

## Commands

```bash
# backend (needs backend/.env: MONGO_URI, PORT=8000, JWT_SECRET, JWT_EXPIRES)
cd backend && npm run dev      # node --watch src/app.js
cd backend && npm start        # node src/app.js

# frontend
cd frontend && npm start       # dev server on http://localhost:3000
cd frontend && npm run build
cd frontend && npm test        # Jest via react-scripts (no test files exist yet)
cd frontend && npm test -- --watchAll=false src/path/to/File.test.js   # single test

# face recognition service (needs FACE_SERVICE_KEY in root .env and backend/.env)
docker compose up -d --build face-service   # 127.0.0.1:5005, GET /health
```

Backend has no tests or linter. Frontend lint is the CRA built-in ESLint (`react-app` config), surfaced during `npm start`/`build`.

Seed data (run from `backend/`, in this order; `class.js` requires students to exist first — register some or add via admin UI):
`node seed/admin.js` → `node seed/teacher.js` → `node seed/class.js` → `node seed/attendance.js`; optionally `node seed/room.js` (sample exam rooms). There is no giáo vụ seed — admin creates giáo vụ accounts in the UI (nav "Giáo vụ"). All seeded accounts use password `123456` (admin: `admin.ad000000@sis.hust.edu.vn`).

One-off migration (backend stopped, back up first): `node scripts/migrate-rooms.js [--dry-run]` turns legacy `ExamClasses.rooms[].room` strings into `Room` docs + `roomId`, drops `maxPerRoom`, reports duplicate `examCode`s / schedule conflicts, and creates the new indexes.

Optional backend env vars: `QR_SESSION_MINUTES` (default 5), `QR_RADIUS_METERS` (default 50), `FRONTEND_URL` (default `http://localhost:3000`, used to build QR links).

## Architecture

### Auth & roles
- Login sets an httpOnly `token` cookie (JWT payload `{ userId, role }`). All frontend axios calls use `withCredentials: true`; backend CORS is pinned to `http://localhost:3000` with credentials.
- Five roles: `student`, `teacher`, `admin`, `academic_affair` (giáo vụ), `staff` (nhân viên). Each role has its own route file mounted at `/api/students`, `/api/teachers`, `/api/admin`, `/api/academic-affairs`, `/api/staffs`, which applies `verifyToken` + `authorize(role)` once via `router.use(...)`. `/api/auth` handles register/login/verify/profile.
- Staff (nhân viên) currently only invigilates: `staff.route.js` mounts the same exam-attendance handlers as the teacher's `/exams/...` routes. Who can be assigned as invigilator is `utils/role.js#INVIGILATOR_ROLES` (`teacher`, `staff`) — use it (or `isInvigilatorRole`) instead of hard-coding `'teacher'` for anything invigilation-related; class-teacher checks stay `teacher` only. Admin and giáo vụ manage staff accounts (`.../staffs`, same factories as teachers, incl. Excel import); a staff can't be deleted while invigilating or once they are `teacherId` of an attendance.
- Giáo vụ helps admin with management only: students/teachers/staff (CRUD, reset password, student face photos), classes (CRUD, add/remove students), exam splits and exam rooms. It has **no attendance access at all** (no routes; its class detail `GET /classes/:classId` → `classController.getClassDetail` returns `{ class }` without attendances; `findAccessibleExamRoom` returns 403). Only admin manages giáo vụ accounts (`/api/admin/academic-affairs`). `utils/role.js#isManager` = admin or giáo vụ.
- Frontend: `AuthContext` calls `/api/auth/verify` on load; `RoleRoute` guards each role's subtree (`/student`, `/teacher`, `/admin`, `/academic-affair`, `/staff` — see `utils/role.js#ROLE_HOME`) in `App.js`, all rendered inside `MainLayout`. Redirects to `/login` keep `state.from` so the user returns after login.
- Emails must match `name.surname<6 digits>@sis.hust.edu.vn`. On register, the student code (MSSV) and `schoolYear` (khóa) are derived from those digits (e.g. `...215555` → code `20215555`, schoolYear 66).

### Backend layout
- Controllers are shared across roles; the same handler is mounted on multiple role routers and enforces per-user scoping internally. `utils/class.js#findAccessibleClass` is the standard access check: admin/giáo vụ → any class, teacher → classes they teach, student → classes they're enrolled in. Returns `{ cls }` or `{ status, message }`.
- `user.controller.js` uses role-parameterized factories (`getAllUsers('student')`, `updateUser('teacher')`, `resetPassword('student')`, …) driven by a `ROLES` config map (student, teacher, academic_affair), so user management shares one implementation. Factories always filter by `{ _id, role }` so a route can only touch users of its own role (giáo vụ can't reset an admin's password).
- **Excel import** (students/teachers, admin + giáo vụ, `POST .../students/import` / `.../teachers/import`, `user.controller.js#importUsers`): the frontend parses the `.xlsx` (`utils/userExcel.js`, `exceljs` loaded via dynamic `import()`) and sends `{ rows: [{ name, code, email, gender, dob }], dryRun }` (≤ 1000 rows; `express.json` limit raised to 1mb). Rows are checked with the same rules as single create (`adminValidate.js#newUserRules('rows.*.')`, errors grouped per row instead of rejecting the request), plus existing code/email in DB and duplicates inside the file (first one wins). Invalid rows are skipped, valid ones go in one `insertMany({ ordered: false })` with the default password hashed once; response `results[i] = { errors: { field: message }, created }` in input order. No face data. UI: `UserImportModal` (dry run preview → import → download error rows).
- Validation uses `express-validator` chains in `validation/` ending with a shared `validate` middleware that returns `{ success: false, errors: [{ field, message }] }`.
- Classes store their schedule (`dayOfWeek` in Vietnamese, `HH:mm` times) plus an explicit `date[]` list of session dates.

### Attendance model
- One `Attendances` document per `(classId, date)` with an embedded `records[]` array (`status: 'yes' | 'no' | null`, `method: manual|qr|face`). Face check-in exists only for exam rooms (see below).
- `examCode` distinguishes the two kinds of session in the same collection: `null` (or missing) = a class session, a string = the single attendance session of that exam room (partial unique index on `(classId, examCode)`). Every class-session query in `attendance.controller.js` must include `examCode: null` (`CLASS_SESSION`), otherwise exam sessions leak into class attendance.
- Dates are compared as `YYYY-MM-DD` keys; "today" is computed in `Asia/Ho_Chi_Minh` (`utils/attendance.js#todayInVN` / `dateKeyInVN`).
- **QR check-in flow:** teacher starts a session (`POST /api/teachers/timetable/:classId/qr-session`, today only, optional teacher geolocation) → backend stores a random `qrToken`, `expiresAt`, optional `location`/`radius` on that day's Attendances doc → frontend shows a QR encoding `${FRONTEND_URL}/attendance/verify?token=...` → student opens `AttendanceVerifyPage`, which calls `GET/POST /api/students/attendance/qr`. If the session has a location, the student's browser geolocation is required and checked with Haversine distance against `radius`.
- A QR session is active iff `qrToken` set, `endedAt == null`, and `expiresAt > now` (`activeQrFilter` / `isQrActive`). Check-in uses an atomic `updateOne` with `$elemMatch` to avoid races between concurrent students. Opening a session (class or exam) goes through `applyQrSession` + `parseQrMinutes`. The student QR endpoints serve both kinds; for exam sessions `findQrAttendance` checks membership against the room's `students`, not the class.
- Manual saves go through `mergeManualRecords`, which preserves QR check-in metadata for students whose status didn't change.

### Exam classes (chia lớp thi)
- One `ExamClasses` document per class (`classId` unique — each class has exactly one exam), with embedded `rooms[]` (= lớp thi: `examCode`, `roomId` → `Room`, `startTime`/`endTime`, `invigilators` = teacher `Users` refs, `students`). `examCode` is unique across the whole system (partial unique multikey index; duplicates inside one doc are caught by `examValidate`). Saving overwrites the whole document (`PUT .../exam`); there is no draft/publish state — students see their room (`GET /api/students/exams`) as soon as it's saved. Responses that display the room populate `rooms.roomId` and send its code as `room` (`utils/exam.js#roomCodeOf`).
- `Room` (phòng thi, `models/Room.js`, `room.controller.js` on admin + giáo vụ `/rooms`): `code` stored trimmed + uppercase (case-insensitive unique), `capacity` > 0, `building` ≤ 32 (free string on the backend; the frontend form picks it from `utils/buildings.js#BUILDINGS`), `description` ≤ 256. Delete is blocked once any exam class uses the room; lowering `capacity` or deactivating is blocked while it still has an unlocked exam class (`hasUnlockedExamInRoom`). Detail returns the exam classes using the room in a semester (`Classes.semester`).
- **Lock rule (per exam class):** an exam class is locked once it has an `Attendances` doc for its `examCode` **or** its exam date is past (treated as attended) — `utils/exam.js#getLockedExamCodes`. Locked exam classes can't be edited, deleted, or have students moved in/out; any locked one blocks `DELETE .../exam`. Admin deleting an exam attendance session unlocks that exam class (if not past).
- **Optimistic concurrency:** save (`body.updatedAt`) and delete (`?updatedAt=`) must send the `updatedAt` of the version the client loaded (`null` = not split yet); a mismatch → 409 "đã được người khác cập nhật". The write itself is a compare-and-set (`findOneAndUpdate`/`deleteOne` filtered on `updatedAt`, or `create` + unique `classId` for the first split), so two users saving the same class at once can't silently overwrite each other. Any other write to `ExamClasses` must go through Mongoose so `updatedAt` changes.
- `exam.controller.js`: `getClassExam` is mounted for teacher (read-only, `/timetable/:classId/exam`), admin and giáo vụ; `PUT`/`DELETE .../exam` only for admin + giáo vụ. Save checks, in order: locked exam classes sent back unchanged; every class student assigned to exactly one exam class; rooms exist, and for unlocked rows are active with `students ≤ capacity`; invigilators have a role in `INVIGILATOR_ROLES` (the response's `invigilatorOptions` lists them, teachers first); `examCode` not used by another class; no schedule conflict (`findExamConflicts`: same room / invigilator / student with overlapping `[start, end)`, against other rows and other classes' exams). Row-level errors come back as `{ errors: [{ field: 'rooms[i]', message }] }`.
- Client-side (`frontend/src/utils/exam.js`): `fillRooms` sorts students in Vietnamese name order (given name → family name → MSSV) and fills unlocked rows top-down up to each room's capacity; it reruns whenever a row's room changes or a row is deleted. `validateExamDraft` mirrors the save rules. `ExamRoomPage` (role prop: teacher read-only / admin / giáo vụ without the attendance button) edits the draft table; `ExamRoomStudentModal` lists/moves students of one row.
- Adding students to a class is blocked when its exam split exists and every exam class is locked.
- Deletes never cascade — a record can only be deleted if it has no dependent data, otherwise 409: an exam split can't be deleted once any exam class is locked; a room can't be deleted once used; a class is blocked if it has an `ExamClasses` doc or any `Attendances` (class or exam); a student is blocked if in any class, exam room, attendance record or project; a teacher is blocked if teaching a class, invigilating, `teacherId` of any attendance, or owning a project; a staff is blocked if invigilating or `teacherId` of any attendance. A project (or one member) can be deleted while members only exist in the list, but not once any member has `title`/`fileUrl`/`score`/`comment`/`submittedAt` (`memberHasData`).
- `removeStudentFromClass` is blocked if the student has a non-null attendance record in that class (class or exam session) or sits in a locked exam class; otherwise it also `$pull`s them from the class's exam rooms and their null attendance records. `updateClass` only writes `EDITABLE_CLASS_FIELDS` (not `students`) and rejects removing a `date` that already has a class session.
- Each room's `startTime`/`endTime` must fall on the same VN day (`examValidate`); that day is the exam date (`utils/exam.js#examDateKey`).
- **Exam attendance** (`examAttendance.controller.js`, teacher / staff `/exams/:classId/rooms/:examCode/...`, admin `/classes/:classId/exam/rooms/:examCode/...`): access via `utils/exam.js#findAccessibleExamRoom` — admin and the room's invigilators can take attendance, the class's teacher can only view. QR only on the exam date (admin too); manual: invigilators only on the exam date, admin any time. Invigilators find their rooms via `GET /api/{teachers,staffs}/exams` (`InvigilationPage`, nav "Coi thi"); `InvigilationPage` (teacher/staff) and `ExamAttendancePage` (teacher/staff/admin) pick their service via `role` prop. `Attendances.teacherId` is whoever last took attendance — it can be a staff.
- Only admin can delete an exam attendance session (`DELETE /api/admin/classes/:classId/exam/rooms/:examCode/attendance`, mirroring class-session deletion which is also admin-only).

### Face check-in (điểm danh khuôn mặt, exam rooms only)
- `face-service/app.py` exposes only `POST /embed` (raw JPEG bytes, `Authorization: Bearer FACE_SERVICE_KEY`, `?anti_spoofing=1`) → one 512-d embedding, fixed **Facenet512 + RetinaFace**, ONNX engine; errors are 422 `{ code: BAD_IMAGE | NO_FACE | MULTIPLE_FACES | SPOOF }`. It never accepts paths/URLs. Runs with 1 gunicorn worker/thread (RetinaFace isn't thread-safe); deepface is pinned to a commit in `requirements.txt`.
- Matching lives in Node (`utils/face.js`): cosine distance against the **room's** students only; a match needs `distance <= FACE_MATCH_THRESHOLD` (0.30) and a gap of `FACE_MATCH_MARGIN` (0.05) to the runner-up. Embeddings are only compared when `model`/`detector` match (`isComparable`) — changing the model means re-registering.
- `Users.faceData` (`embedding`, `model`, `detector`, `photoPath`, `registeredAt`) is `select: false`; read it with `.select('+faceData')` and never send `embedding`/`photoPath` to clients. Photos are stored outside any public folder (`FACE_UPLOAD_DIR`, default `backend/uploads/faces`, gitignored) and served only through authenticated endpoints with `Cache-Control: private, no-store` (student: own photo `GET /api/students/face/photo`; admin / giáo vụ: `GET .../students/:id/face/photo`).
- Students upload once (`POST /api/students/face`, multipart `photo`, JPEG only — the frontend re-encodes via canvas in `utils/camera.js`); only admin / giáo vụ can delete (`DELETE .../students/:id/face`) so they can re-upload. Uploads go through `middleware/upload.middleware.js#photoUpload` (multer memory storage, 5MB).
- `POST .../rooms/:examCode/face-checkin` (teacher + staff + admin, `permissions.face` = same rule as QR) embeds the frame with anti-spoofing, then `findOrCreateRoomAttendance` + atomic `$elemMatch` update (`method: 'face'`, `distance` = cosine). Unmatched returns 200 `{ matched: false }` so `FaceCheckInPanel` keeps auto-capturing every 2s; camera frames are not stored.

### Frontend layout
- `services/{auth,student,teacher,staff,admin,academicAffair}Service.js` wrap axios calls with hard-coded `http://localhost:8000/api/...` base URLs (one per role prefix). Invigilation endpoints shared by teacher and staff are built once by `services/invigilationService.js#createInvigilationService(apiUrl)` (spread into `teacherService`, the whole of `staffService`). Management endpoints shared by admin and giáo vụ are built once by `services/manageService.js#createManageService(apiUrl)`; pages shared by both (`UserManagePage`, `ClassManagePage`, `AdminAttendancePage`, `RoomManagePage`, `ClassStudentModal`, `AdminFacePanel`) pick the service and base path via `hooks/useManageService.js` (by logged-in role); `AdminAttendancePage` hides all attendance UI for giáo vụ.
- `hooks/useClassAttendance.js` loads class info + attendances and builds `attendanceMap[date].recordMap[studentId]`; it's shared by the teacher `AttendancePage` and `AdminAttendancePage`. The `fetchData` argument must be stable (`useCallback`).
- Class detail (`GET /api/admin/classes/:id`, `/api/academic-affairs/classes/:id`, `/api/teachers/timetable/:id/attendance`) accepts `?page&limit`: `utils/class.js#loadClassDetail` then returns only that page in `class.students` (class order) plus `pagination`; without `limit` it returns the whole class with `pagination: null` (used by `ClassStudentModal`/`ClassEditModal` and manual attendance). `class.studentCount` is always the full size — use it, not `students.length`. `attendances` are never paginated. `ManualAttendancePicker` takes `loadStudents()` and fetches the full class when opened, because `mergeManualRecords` replaces a day's whole `records[]`.
- Server-paginated tables (`UserManagePage`, `ClassManagePage`, `RoomManagePage`, `ProjectManagePage`, plus the student table of `AdminAttendancePage` / teacher `AttendancePage`) all render `components/TablePagination.js` under the table: page buttons on the left, rows-per-page select (`PAGE_SIZE_OPTIONS` 50/100/300, default 50) on the right of the same row; changing the size resets to page 1, STT = `(page - 1) * limit + index + 1`.
- Several routes in `App.js` are still `PlaceholderPage` stubs (scholarship, support, contact, settings, student/teacher project pages).
