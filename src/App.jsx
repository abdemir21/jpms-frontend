import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import Layout from "./components/Layout";
import PublicShell from "./components/PublicShell";
import { Loading } from "./components/ui";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Journals from "./pages/Journals";
import JournalDetail from "./pages/JournalDetail";
import MyManuscripts from "./pages/MyManuscripts";
import ManuscriptForm from "./pages/ManuscriptForm";
import ManuscriptDetail from "./pages/ManuscriptDetail";
import ReviewInvitations from "./pages/ReviewInvitations";
import ReviewInvitationDetail from "./pages/ReviewInvitationDetail";
import EditorInvitations from "./pages/EditorInvitations";
import EditorialQueue from "./pages/EditorialQueue";
import JournalAdmin from "./pages/JournalAdmin";
import AdminUsers from "./pages/AdminUsers";
import AdminJournals from "./pages/AdminJournals";
import Profile from "./pages/Profile";
import Notifications from "./pages/Notifications";
import AdminEmailLogs from "./pages/AdminEmailLogs";
import JournalIssues from "./pages/JournalIssues";
import JournalAnalytics, { JournalReviewerStats } from "./pages/JournalAnalytics";
import JournalApc from "./pages/JournalApc";
import { ArticlePage, ArticleSearch, IssuePage, JournalArchive } from "./pages/PublicReader";
import { ForgotPassword, ResetPassword, VerifyEmail } from "./pages/AccountPages";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="center-screen"><Loading label="Loading session…" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return children;
}

/** Public page: inside the app layout when logged in, inside the public frame otherwise. */
function PublicPage({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center-screen"><Loading label="Loading session…" /></div>;
  return user ? <Layout>{children}</Layout> : <PublicShell>{children}</PublicShell>;
}

function RequireAdmin({ children }) {
  const { isAdmin } = useAuth();
  return isAdmin ? children : <Navigate to="/dashboard" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      {/* The public home page is the first page for everyone, logged in or not. */}
      <Route path="/" element={<Home />} />
      {/* The journal API is public, so visitors can browse journals without logging in. */}
      <Route path="/journals" element={<PublicPage><Journals /></PublicPage>} />
      <Route path="/journals/:journalId" element={<PublicPage><JournalDetail /></PublicPage>} />
      <Route path="/journals/:journalId/archive" element={<PublicPage><JournalArchive /></PublicPage>} />
      <Route path="/journals/:journalId/issues/:issueId" element={<PublicPage><IssuePage /></PublicPage>} />
      <Route path="/articles" element={<PublicPage><ArticleSearch /></PublicPage>} />
      <Route path="/articles/:articleId" element={<PublicPage><ArticlePage /></PublicPage>} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="manuscripts" element={<MyManuscripts />} />
        <Route path="manuscripts/new" element={<ManuscriptForm />} />
        <Route path="manuscripts/:manuscriptId" element={<ManuscriptDetail />} />
        <Route path="manuscripts/:manuscriptId/edit" element={<ManuscriptForm />} />
        <Route path="reviews" element={<ReviewInvitations />} />
        <Route path="reviews/:invitationId" element={<ReviewInvitationDetail />} />
        <Route path="editor-invitations" element={<EditorInvitations />} />
        <Route path="editorial/:journalId" element={<EditorialQueue />} />
        <Route path="journal-admin/:journalId" element={<JournalAdmin />} />
        <Route path="journal-admin/:journalId/issues" element={<JournalIssues />} />
        <Route path="journal-admin/:journalId/analytics" element={<JournalAnalytics />} />
        <Route path="journal-admin/:journalId/reviewers" element={<JournalReviewerStats />} />
        <Route path="journal-admin/:journalId/apc" element={<JournalApc />} />
        <Route path="profile" element={<Profile />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="admin/users" element={<RequireAdmin><AdminUsers /></RequireAdmin>} />
        <Route path="admin/journals" element={<RequireAdmin><AdminJournals /></RequireAdmin>} />
        <Route path="admin/email-logs" element={<RequireAdmin><AdminEmailLogs /></RequireAdmin>} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}
