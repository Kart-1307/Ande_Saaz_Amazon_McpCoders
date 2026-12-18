import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './auth';
import { InternalNavbar } from './components/InternalNavbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { WalkthroughBot } from './components/WalkthroughBot';
import { WalkthroughProvider } from './components/WalkthroughContext';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { LibraryPage } from './pages/LibraryPage';
import { LoginPage } from './pages/LoginPage';
import { ProcessingPage } from './pages/ProcessingPage';
import { RecipeDetailPage } from './pages/RecipeDetailPage';
import { RecordPage } from './pages/RecordPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignupPage } from './pages/SignupPage';
import { UploadPage } from './pages/UploadPage';

function AnimatedRoutes() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: 12, scale: 0.992 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.995 }}
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      >
        <Routes location={location}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<InternalLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/record" element={<RecordPage />} />
              <Route path="/upload" element={<UploadPage />} />
              <Route path="/processing/:recipeId" element={<ProcessingPage />} />
              <Route path="/recipes/:recipeId" element={<RecipeDetailPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<LandingPage />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

function InternalLayout() {
  return (
    <div className="min-h-screen bg-[#FAF5EC]/75">
      <InternalNavbar />
      <main className="min-h-[calc(100vh-80px)]">
        <Outlet />
      </main>
    </div>
  );
}

function InternalWalkthroughBot() {
  const location = useLocation();
  const publicPaths = ['/', '/login', '/signup'];
  if (publicPaths.includes(location.pathname)) {
    return null;
  }
  return <WalkthroughBot />;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AuthProvider>
          <WalkthroughProvider>
            <div className="bg-parchment-grain flex min-h-screen flex-col bg-parchment text-tamarind">
              <AnimatedRoutes />
              <InternalWalkthroughBot />
            </div>
          </WalkthroughProvider>
        </AuthProvider>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
