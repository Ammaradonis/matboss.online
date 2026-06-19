import { Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage';
import PricingPage from './pages/PricingPage';
import UkPricingPage from './pages/UkPricingPage';
import AuPricingPage from './pages/AuPricingPage';
import CaPricingPage from './pages/CaPricingPage';
import EuPricingPage from './pages/EuPricingPage';
import CheckoutPage from './pages/CheckoutPage';
import BankTransferPage from './pages/BankTransferPage';
import OnboardingPage from './pages/OnboardingPage';
import TermsOfServicePage from './pages/TermsOfServicePage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import DmarcPolicyPage from './pages/DmarcPolicyPage';
import NewsPage from './pages/NewsPage';
import BlogPostPage from './pages/BlogPostPage';
import DemoPage from './pages/DemoPage';
import AdminPage from './pages/AdminPage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/homepage" element={<HomePage />} />
      <Route path="/demo" element={<DemoPage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/uk-pricing" element={<UkPricingPage />} />
      <Route path="/au-pricing" element={<AuPricingPage />} />
      <Route path="/ca-pricing" element={<CaPricingPage />} />
      <Route path="/eu-pricing" element={<EuPricingPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/bank-transfer" element={<BankTransferPage />} />
      <Route path="/terms" element={<TermsOfServicePage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/dmarc" element={<DmarcPolicyPage />} />
      <Route path="/news" element={<NewsPage />} />
      <Route path="/news/:category/:slug" element={<BlogPostPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
    </Routes>
  );
}
