import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { ElderlyLayout } from './components/ElderlyLayout.jsx';
import { AdminLayout } from './components/AdminLayout.jsx';
import { LoginPage } from './pages/LoginPage.jsx';

import { ElderlyHome } from './pages/elderly/ElderlyHome.jsx';
import { ElderlyAssistant } from './pages/elderly/ElderlyAssistant.jsx';
import { ElderlyMedications } from './pages/elderly/ElderlyMedications.jsx';
import { ElderlyCalendar } from './pages/elderly/ElderlyCalendar.jsx';
import { ElderlyWellness } from './pages/elderly/ElderlyWellness.jsx';
import { ElderlySafetyAdmin } from './pages/elderly/ElderlySafetyAdmin.jsx';
import { ElderlyPrivacy } from './pages/elderly/ElderlyPrivacy.jsx';
import { ElderlyContacts } from './pages/elderly/ElderlyContacts.jsx';
import { ElderlyHub } from './pages/elderly/ElderlyHub.jsx';

import { AdminDashboard } from './pages/admin/AdminDashboard.jsx';
import { AdminAlerts } from './pages/admin/AdminAlerts.jsx';
import { AdminAccounts } from './pages/admin/AdminAccounts.jsx';
import { AdminCarePlan } from './pages/admin/AdminCarePlan.jsx';
import { AdminMedicalSummary } from './pages/admin/AdminMedicalSummary.jsx';
import { AdminInsights } from './pages/admin/AdminInsights.jsx';
import { AdminFamilyNotes } from './pages/admin/AdminFamilyNotes.jsx';
import { AdminEvaluation } from './pages/admin/AdminEvaluation.jsx';
import { AdminPrivacy } from './pages/admin/AdminPrivacy.jsx';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'elderly') return <Navigate to="/elderly" replace />;
  if (user.role === 'medical_staff') return <Navigate to="/admin/medical-summary" replace />;
  return <Navigate to="/admin" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      {/* Elderly Portal (User role) */}
      <Route
        path="/elderly"
        element={
          <ProtectedRoute roles={['elderly']}>
            <ElderlyLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ElderlyHome />} />
        <Route path="assistant" element={<ElderlyAssistant />} />
        <Route path="medications" element={<ElderlyMedications />} />
        <Route path="calendar" element={<ElderlyCalendar />} />
        <Route path="wellness" element={<ElderlyWellness />} />
        <Route path="safety-admin" element={<ElderlySafetyAdmin />} />
        <Route path="privacy" element={<ElderlyPrivacy />} />
        <Route path="contacts" element={<ElderlyContacts />} />
        <Route path="more" element={<ElderlyHub />} />
      </Route>

      {/* Caregiver / Family & Medical Staff Portal */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['caregiver', 'medical_staff']}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="alerts" element={<AdminAlerts />} />
        <Route path="accounts" element={<ProtectedRoute roles={['caregiver']}><AdminAccounts /></ProtectedRoute>} />
        <Route path="care-plan" element={<ProtectedRoute roles={['caregiver']}><AdminCarePlan /></ProtectedRoute>} />
        <Route path="family-notes" element={<ProtectedRoute roles={['caregiver']}><AdminFamilyNotes /></ProtectedRoute>} />
        <Route path="medical-summary" element={<AdminMedicalSummary />} />
        <Route path="insights" element={<ProtectedRoute roles={['caregiver']}><AdminInsights /></ProtectedRoute>} />
        <Route path="evaluation" element={<ProtectedRoute roles={['caregiver']}><AdminEvaluation /></ProtectedRoute>} />
        <Route path="privacy" element={<AdminPrivacy />} />
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
