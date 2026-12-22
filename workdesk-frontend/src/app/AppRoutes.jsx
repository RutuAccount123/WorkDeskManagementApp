import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext.jsx';
import AppLayout from '@/components/layout/AppLayout.jsx';
import LoginPage from '@/features/auth/LoginPage.jsx';
import AdminDashboardPage from '@/features/dashboard/AdminDashboardPage.jsx';
import MyWorkPage from '@/features/my-work/MyWorkPage.jsx';
import TasksPage from '@/features/tasks/TasksPage.jsx';
import TaskDetailPage from '@/features/tasks/TaskDetailPage.jsx';
import EmployeesPage from '@/features/employees/EmployeesPage.jsx';
import EmployeeDetailPage from '@/features/employees/EmployeeDetailPage.jsx';
import RecurringPage from '@/features/recurring/RecurringPage.jsx';
import HolidaysPage from '@/features/holidays/HolidaysPage.jsx';
import InstrumentsPage from '@/features/instruments/InstrumentsPage.jsx';
import PoliciesPage from '@/features/policies/PoliciesPage.jsx';
import PolicyDetailPage from '@/features/policies/PolicyDetailPage.jsx';
import MyPoliciesPage, { MyPolicyDetailPage } from '@/features/policies/MyPoliciesPage.jsx';
import WorkflowsPage from '@/features/workflows/WorkflowsPage.jsx';
import WorkflowEditorPage from '@/features/workflows/WorkflowEditorPage.jsx';
import WorkflowSheetPage from '@/features/workflows/WorkflowSheetPage.jsx';
import ReportsPage from '@/features/reports/ReportsPage.jsx';
import AccountPage from '@/features/account/AccountPage.jsx';
import TicketsPage from '@/features/tickets/TicketsPage.jsx';
import MyRepeatingPage from '@/features/recurring/MyRepeatingPage.jsx';
import LeavePage from '@/features/leave/LeavePage.jsx';
import NotesPage from '@/features/notes/NotesPage.jsx';
import EventsPage from '@/features/events/EventsPage.jsx';
import BulletinPage from '@/features/bulletin/BulletinPage.jsx';
import HomePage from '@/features/home/HomePage.jsx';
import SettingsPage from '@/features/settings/SettingsPage.jsx';

/** Every screen in the app, and who can open it. */
export default function AppRoutes() {
  const { user, isAdmin, isFullAdmin, loading } = useAuth();
  if (loading) return <div className="boot">Loading…</div>;
  if (!user) return <LoginPage />;

  return (
    <Routes>
      <Route element={<AppLayout />}>
        {/* shared */}
        {/* after signing in: every part of Work Desk as a card */}
        <Route index element={<HomePage />} />
        <Route path="my-work" element={<MyWorkPage />} />
        {isAdmin && <Route path="dashboard" element={<AdminDashboardPage />} />}
        {/* everyone: My Profile (ID card, PDF, points by month) */}
        <Route path="my-dashboard" element={<MyWorkPage personalDashboard />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="tasks/:id" element={<TaskDetailPage />} />
        <Route path="tickets" element={<TicketsPage />} />
        <Route path="leave" element={<LeavePage />} />
        <Route path="notes" element={<NotesPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="bulletin" element={<BulletinPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="holidays" element={<HolidaysPage />} />
        <Route path="instruments" element={<InstrumentsPage />} />
        <Route path="workflows" element={<WorkflowsPage />} />
        <Route path="workflows/new" element={<WorkflowEditorPage />} />
        <Route path="workflows/:id/sheet" element={<WorkflowSheetPage />} />
        <Route path="workflows/:id" element={<WorkflowSheetPage />} />
        <Route path="workflows/:id/edit" element={<WorkflowEditorPage />} />
        <Route path="account" element={<AccountPage />} />
        {/* everyone: the policies they are a member of */}
        <Route path="my-policies" element={<MyPoliciesPage />} />
        <Route path="my-policies/:id" element={<MyPolicyDetailPage />} />

        {/* admin only */}
        {isAdmin && <Route path="employees" element={<EmployeesPage />} />}
        {isAdmin && <Route path="employees/:id" element={<EmployeeDetailPage />} />}
        {isAdmin && <Route path="recurring" element={<RecurringPage />} />}
        {isAdmin && <Route path="settings" element={<SettingsPage />} />}
        {isFullAdmin && <Route path="policies" element={<PoliciesPage />} />}
        {isFullAdmin && <Route path="policies/:id" element={<PolicyDetailPage />} />}
        {/* employees: see their repeating tasks; stopping one is asked for with a ticket */}
        {!isAdmin && <Route path="recurring" element={<MyRepeatingPage />} />}

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
