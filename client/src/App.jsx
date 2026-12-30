import { Outlet, Route, Routes, Navigate } from 'react-router-dom';
import OurClinic from './pages/OurClinic.jsx';
import Insights from './pages/Insights.jsx';
import SiteLayout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import ServicePage from './pages/ServicePage.jsx';
import Contact from './pages/Contact.jsx';
import Privacy from './pages/Privacy.jsx';
import Terms from './pages/Terms.jsx';
import Blog from './pages/Blog.jsx';
import BlogPost from './pages/BlogPost.jsx';
import NotFound from './pages/NotFound.jsx';
import { AuthProvider, RequireStaff } from './admin/auth.jsx';
import { AdminApprove, AdminLogin, StaffLogin } from './admin/Login.jsx';
import AdminLayout from './admin/AdminLayout.jsx';
import Dashboard from './admin/Dashboard.jsx';
import Appointments from './admin/Appointments.jsx';
import Posts from './admin/Posts.jsx';
import PostEditor from './admin/PostEditor.jsx';
import Categories from './admin/Categories.jsx';
import Staff from './admin/Staff.jsx';
import SeoSettings from './admin/SeoSettings.jsx';
import BookingFormEditor from './admin/BookingFormEditor.jsx';
import FollowUps from './admin/FollowUps.jsx';
import FeedbackAdmin from './admin/Feedback.jsx';
import Feedback from './pages/Feedback.jsx';
import NetworkStatus from './components/NetworkStatus.jsx';
import Meet from './pages/Meet.jsx';

export default function App() {
  return (
    <>
    <NetworkStatus />
    <Routes>
        <Route element={<SiteLayout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="clinic" element={<OurClinic />} />
          <Route path="insights" element={<Insights />} />
          <Route path="services" element={<Navigate to={{ pathname: '/', hash: '#services' }} replace />} />
          <Route path="services/:slug" element={<ServicePage />} />
          <Route path="contact" element={<Contact />} />
          <Route path="privacy-policy" element={<Privacy />} />
          <Route path="terms-and-conditions" element={<Terms />} />
          <Route path="feedback/:token" element={<Feedback />} />
          <Route path="blog" element={<Blog />} />
          <Route path="blog/category/:category" element={<Blog />} />
          <Route path="blog/:slug" element={<BlogPost />} />
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* Video consultation room (patients and staff) */}
        <Route path="meet/:room" element={<Meet />} />

        {/* Staff area: sign-in state is only checked here, not on public pages */}
        <Route element={<AuthProvider><Outlet /></AuthProvider>}>
        <Route path="staff/login" element={<StaffLogin />} />
        <Route path="admin/login" element={<AdminLogin />} />
        <Route path="admin/approve" element={<AdminApprove />} />
        <Route path="admin" element={<RequireStaff><AdminLayout /></RequireStaff>}>
          <Route index element={<Dashboard />} />
          <Route path="appointments" element={<RequireStaff perm="appointments"><Appointments /></RequireStaff>} />
          <Route path="posts" element={<RequireStaff perm="blog"><Posts /></RequireStaff>} />
          <Route path="posts/new" element={<RequireStaff perm="blog"><PostEditor /></RequireStaff>} />
          <Route path="posts/:slug" element={<RequireStaff perm="blog"><PostEditor /></RequireStaff>} />
          <Route path="categories" element={<RequireStaff perm="categories"><Categories /></RequireStaff>} />
          <Route path="staff" element={<RequireStaff perm="staff"><Staff /></RequireStaff>} />
          <Route path="seo" element={<RequireStaff perm="settings"><SeoSettings /></RequireStaff>} />
          <Route path="follow-ups" element={<RequireStaff perm="appointments"><FollowUps /></RequireStaff>} />
          <Route path="feedback" element={<RequireStaff perm="appointments"><FeedbackAdmin /></RequireStaff>} />
          <Route path="booking-form" element={<RequireStaff perm="settings"><BookingFormEditor /></RequireStaff>} />
        </Route>
        </Route>
    </Routes>
    </>
  );
}
