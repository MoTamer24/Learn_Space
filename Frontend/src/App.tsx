import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Role } from './api';
import { AuthProvider, homePathFor, useAuth } from './auth';
import { AppLayout, Loading } from './components';
import { LoginPage, ProfilePage, RegisterPage, TeacherProfileForm } from './pages/Auth';
import {
  AssignmentPage,
  CourseDetailPage,
  ExplorePage,
  GradesPage,
  LecturePage,
  MyCoursesPage,
  QuizPage,
  StudentDashboard,
  TeacherSpacePage,
  TeachersPage,
  TodoPage,
} from './pages/Student';
import { ChatListPage, ChatPage } from './pages/Messages';
import { CourseChatPage, QuestionPoolPage } from './pages/Rag';
import { AssignmentFormPage, CourseFormPage, GradingPage, LectureFormPage, LectureManagePage, ManageCoursePage, QuizBuilderPage, StudentsPage, TeacherCoursesPage, TeacherDashboard } from './pages/Teacher';
import {
  TeacherAssignmentDetailPage,
  TeacherAssignmentsPage,
  TeacherAttemptPage,
  TeacherInboxPage,
  TeacherQuizAnalyticsPage,
  TeacherQuizzesPage,
  TeacherSubmissionPage,
} from './pages/TeacherWork';

function RequireAuth({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (role && user.role !== role) return <Navigate to={homePathFor(user)} replace />;
  return <>{children}</>;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Loading LearnSpace…" />;
  return <Navigate to={homePathFor(user)} replace />;
}

const student = (element: ReactNode) => <RequireAuth role="Student">{element}</RequireAuth>;
const teacher = (element: ReactNode) => <RequireAuth role="Teacher">{element}</RequireAuth>;

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route path="/student" element={student(<StudentDashboard />)} />
            <Route path="/explore" element={student(<ExplorePage />)} />
            <Route path="/teachers" element={student(<TeachersPage />)} />
            <Route path="/teachers/:id" element={student(<TeacherSpacePage />)} />
            <Route path="/my-courses" element={student(<MyCoursesPage />)} />
            <Route path="/todo" element={student(<TodoPage />)} />
            <Route path="/chat" element={student(<ChatListPage />)} />
            <Route path="/inbox" element={<Navigate to="/chat" replace />} />
            <Route path="/messages/:id" element={<ChatPage />} />
            <Route path="/grades" element={student(<GradesPage />)} />
            <Route path="/courses/:id" element={<CourseDetailPage />} />
            <Route path="/courses/:id/lectures" element={<CourseDetailPage />} />
            <Route path="/courses/:id/quizzes" element={<CourseDetailPage />} />
            <Route path="/courses/:id/assignments" element={<CourseDetailPage />} />
            <Route path="/courses/:id/chat" element={<CourseChatPage />} />
            <Route path="/courses/:courseId/lectures/:lectureId" element={<LecturePage />} />
            <Route path="/courses/:courseId/assignments/:assignmentId" element={<AssignmentPage />} />
            <Route path="/quizzes/:id" element={<QuizPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/teacher" element={teacher(<TeacherDashboard />)} />
            <Route path="/teacher/setup" element={teacher(<TeacherProfileForm setup />)} />
            <Route path="/teacher/courses/new" element={teacher(<CourseFormPage />)} />
            <Route path="/teacher/courses/:id/edit" element={teacher(<CourseFormPage />)} />
            <Route path="/teacher/courses/:id/manage" element={teacher(<ManageCoursePage />)} />
            <Route path="/teacher/courses/:id/question-pool" element={teacher(<QuestionPoolPage />)} />
            <Route path="/teacher/courses/:id/students" element={teacher(<StudentsPage />)} />
            <Route path="/teacher/courses/:courseId/quizzes/new" element={teacher(<QuizBuilderPage />)} />
            <Route path="/teacher/courses/:courseId/assignments/new" element={teacher(<AssignmentFormPage />)} />
            <Route path="/teacher/courses/:courseId/assignments/:assignmentId/edit" element={teacher(<AssignmentFormPage />)} />
            <Route path="/teacher/courses/:courseId/lectures/new" element={teacher(<LectureFormPage />)} />
            <Route path="/teacher/courses/:courseId/lectures/:lectureId" element={teacher(<LectureManagePage />)} />
            <Route path="/teacher/quizzes/:id/edit" element={teacher(<QuizBuilderPage />)} />
            <Route path="/teacher/courses" element={teacher(<TeacherCoursesPage />)} />
            <Route path="/teacher/quizzes" element={teacher(<TeacherQuizzesPage />)} />
            <Route path="/teacher/quizzes/:id" element={teacher(<TeacherQuizAnalyticsPage />)} />
            <Route path="/teacher/quizzes/:id/attempts/:attemptId" element={teacher(<TeacherAttemptPage />)} />
            <Route path="/teacher/assignments" element={teacher(<TeacherAssignmentsPage />)} />
            <Route path="/teacher/assignments/:id" element={teacher(<TeacherAssignmentDetailPage />)} />
            <Route path="/teacher/assignments/:id/submissions/:submissionId" element={teacher(<TeacherSubmissionPage />)} />
            <Route path="/teacher/inbox" element={teacher(<TeacherInboxPage />)} />
            <Route path="/teacher/chat" element={teacher(<ChatListPage />)} />
            <Route path="/teacher/students" element={teacher(<StudentsPage />)} />
            <Route path="/teacher/grading" element={teacher(<GradingPage />)} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
