import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import Login from './pages/Login';
import ResetPassword from './pages/ResetPassword';
import Dashboard from './pages/Dashboard';
import FormCatalog from './pages/FormCatalog';
import RequestForm from './pages/RequestForm';
import MyRequests from './pages/MyRequests';
import RequestDetail from './pages/RequestDetail';
import Inbox from './pages/Inbox';
import MySignature from './pages/MySignature';
import Delegations from './pages/Delegations';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import Verify from './pages/Verify';
import Users from './pages/admin/Users';
import Departments from './pages/admin/Departments';
import Forms from './pages/admin/Forms';
import FormEditor from './pages/admin/FormEditor';
import Workflows from './pages/admin/Workflows';
import WorkflowBuilder from './pages/admin/WorkflowBuilder';
import AuditLog from './pages/admin/AuditLog';
import Reports from './pages/admin/Reports';
import AllRequests from './pages/admin/AllRequests';

function Protected({ children, need }) {
  const { user, loading, isAdmin, isFaculty, isStudent } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  const ok = !need || (need === 'admin' && isAdmin) || (need === 'faculty' && (isFaculty || isAdmin)) || (need === 'student' && isStudent);
  return ok ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify/:code" element={<Verify />} />
      <Route path="/verify" element={<Verify />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="new" element={<Protected need="student"><FormCatalog /></Protected>} />
        <Route path="new/:formId" element={<Protected need="student"><RequestForm /></Protected>} />
        <Route path="requests" element={<Protected need="student"><MyRequests /></Protected>} />
        <Route path="requests/:id" element={<RequestDetail />} />
        <Route path="requests/:id/edit" element={<Protected need="student"><RequestForm edit /></Protected>} />
        <Route path="inbox" element={<Protected need="faculty"><Inbox /></Protected>} />
        <Route path="inbox/:id" element={<RequestDetail fromInbox />} />
        <Route path="signature" element={<Protected need="faculty"><MySignature /></Protected>} />
        <Route path="delegation" element={<Protected need="faculty"><Delegations /></Protected>} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="check" element={<Verify embedded />} />
        <Route path="check/:code" element={<Verify embedded />} />
        <Route path="profile" element={<Profile />} />
        <Route path="admin/requests" element={<Protected need="admin"><AllRequests /></Protected>} />
        <Route path="admin/users" element={<Protected need="admin"><Users /></Protected>} />
        <Route path="admin/departments" element={<Protected need="admin"><Departments /></Protected>} />
        <Route path="admin/forms" element={<Protected need="admin"><Forms /></Protected>} />
        <Route path="admin/forms/:id" element={<Protected need="admin"><FormEditor /></Protected>} />
        <Route path="admin/workflows" element={<Protected need="admin"><Workflows /></Protected>} />
        <Route path="admin/workflows/:id" element={<Protected need="admin"><WorkflowBuilder /></Protected>} />
        <Route path="admin/reports" element={<Protected need="admin"><Reports /></Protected>} />
        <Route path="admin/audit" element={<Protected need="admin"><AuditLog /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
