import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import HomePage from './pages/HomePage';
import OnboardingPage from './pages/OnboardingPage';
import TermsOfServicePage from './pages/TermsOfServicePage';
import PrivacyPolicyPage from './pages/PrivacyPolicyPage';
import DmarcPolicyPage from './pages/DmarcPolicyPage';
import NewsPage from './pages/NewsPage';
import BlogPostPage from './pages/BlogPostPage';
import DemoPage from './pages/DemoPage';
import AdminPage from './pages/AdminPage';
import RequireAdmin from './components/admin/RequireAdmin';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import ContentPage from './components/content/ContentPage';
import { SITE_PAGES, V2_SITE_PAGES, V3_SITE_PAGES } from './data/sitePages';

// Load the Stripe checkout bundles only on their routes.
const PricingPage = lazy(() => import('./pages/PricingPage'));
const UkPricingPage = lazy(() => import('./pages/UkPricingPage'));
const AuPricingPage = lazy(() => import('./pages/AuPricingPage'));
const CaPricingPage = lazy(() => import('./pages/CaPricingPage'));
const EuPricingPage = lazy(() => import('./pages/EuPricingPage'));
const PayPalPricingPage = lazy(() => import('./pages/PayPalPricingPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const PayLinkPage = lazy(() => import('./pages/PayLinkPage'));
const BankTransferPage = lazy(() => import('./pages/BankTransferPage'));
const AvailabilityConfigPage = lazy(() => import('./pages/AvailabilityConfigPage'));
const ChristmasLooksPage = lazy(() => import('./pages/ChristmasLooksPage'));
const NotificationCenterPage = lazy(() => import('./pages/NotificationCenterPage'));
const MonitorsPage = lazy(() => import('./pages/MonitorsPage'));
const NotificationSettingsPage = lazy(() => import('./pages/NotificationSettingsPage'));

export default function App() {
  return (
    <Suspense fallback={<div role="status" className="min-h-screen bg-dojo-black p-10 text-center text-gray-400">Loading…</div>}>
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/homepage" element={<HomePage />} />
      {/* Preserve original routes; each 2.0 and 3.0 edition has its own URL. */}
      {[...SITE_PAGES, ...V2_SITE_PAGES, ...V3_SITE_PAGES].map((page) => (
        <Route key={page.path} path={page.path} element={<ContentPage key={page.path} path={page.path} />} />
      ))}
      <Route path="/demo" element={<DemoPage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/uk-pricing" element={<UkPricingPage />} />
      <Route path="/paypal" element={<PayPalPricingPage key="paypal-us" market="us" />} />
      <Route path="/uk-paypal" element={<PayPalPricingPage key="paypal-uk" market="uk" />} />
      <Route path="/au-pricing" element={<AuPricingPage />} />
      <Route path="/ca-pricing" element={<CaPricingPage />} />
      <Route path="/eu-pricing" element={<EuPricingPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
      <Route path="/pay/:token" element={<PayLinkPage />} />
      <Route path="/onboarding" element={<OnboardingPage />} />
      <Route path="/bank-transfer" element={<BankTransferPage />} />
      <Route path="/terms" element={<TermsOfServicePage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/dmarc" element={<DmarcPolicyPage />} />
      <Route path="/news" element={<NewsPage />} />
      <Route path="/news/:category/:slug" element={<BlogPostPage />} />
      <Route path="/admin" element={<RequireAdmin><AdminPage /></RequireAdmin>} />
      <Route path="/admin/availability-config" element={<RequireAdmin><AvailabilityConfigPage /></RequireAdmin>} />
      <Route path="/admin/christmas" element={<RequireAdmin><ChristmasLooksPage /></RequireAdmin>} />
      <Route path="/admin/notifications" element={<RequireAdmin><NotificationCenterPage /></RequireAdmin>} />
      <Route path="/admin/monitors" element={<RequireAdmin><MonitorsPage /></RequireAdmin>} />
      <Route path="/admin/notification-settings" element={<RequireAdmin><NotificationSettingsPage /></RequireAdmin>} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/dashboard" element={<DashboardPage />} />
    </Routes>
    </Suspense>
  );
}
