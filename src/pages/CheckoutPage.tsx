import { useEffect } from 'react';
import SEO from '../components/SEO';
import PricingAnnouncementBar from '../components/pricing/PricingAnnouncementBar';
import SectionCheckout from '../components/pricing/SectionCheckout';
import Footer from '../components/Footer';

export default function CheckoutPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title="Checkout - MatBoss Enrollment Engine"
        description="Secure checkout for MatBoss enrollment automation and onboarding setup."
        canonical="/checkout"
        noindex
      />
      <PricingAnnouncementBar />
      <SectionCheckout />
      <div className="section-divider" />
      <Footer />
    </div>
  );
}
