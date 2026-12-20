import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { OnboardingProvider } from './context/OnboardingContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { GuestRoute, ProtectedRoute } from './routes/ProtectedRoute.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { LandingPage } from './pages/public/LandingPage.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';
import { DashboardPage } from './pages/dashboard/DashboardPage.jsx';
import { CasesListPage } from './pages/cases/CasesListPage.jsx';
import { CaseDetailPage } from './pages/cases/CaseDetailPage.jsx';
import { PoliciesListPage } from './pages/policies/PoliciesListPage.jsx';
import { PolicyDetailPage } from './pages/policies/PolicyDetailPage.jsx';
import { TransactionsPage } from './pages/transactions/TransactionsPage.jsx';
import { ExceptionsPage } from './pages/exceptions/ExceptionsPage.jsx';
import { ReviewsPage } from './pages/reviews/ReviewsPage.jsx';
import { EvaluationsPage } from './pages/evaluations/EvaluationsPage.jsx';
import { OrganizationPage } from './pages/organization/OrganizationPage.jsx';
import { SettingsPage } from './pages/settings/SettingsPage.jsx';
import { ProductGuidePage } from './pages/guide/ProductGuidePage.jsx';

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <OnboardingProvider>
          <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/login"
              element={
                <GuestRoute>
                  <LoginPage />
                </GuestRoute>
              }
            />
            <Route
              path="/register"
              element={
                <GuestRoute>
                  <RegisterPage />
                </GuestRoute>
              }
            />

            {/* Protected workspace routes */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/app/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="cases" element={<CasesListPage />} />
              <Route path="cases/:caseId" element={<CaseDetailPage />} />
              <Route path="policies" element={<PoliciesListPage />} />
              <Route path="policies/:policyId" element={<PolicyDetailPage />} />
              <Route path="transactions" element={<TransactionsPage />} />
              <Route path="exceptions" element={<ExceptionsPage />} />
              <Route path="reviews" element={<ReviewsPage />} />
              <Route path="evaluations" element={<EvaluationsPage />} />
              <Route path="guide" element={<ProductGuidePage />} />
              <Route path="organization" element={<OrganizationPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </BrowserRouter>
        </OnboardingProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
