import { useEffect } from 'react';
import SEO from '../components/SEO';
import PricingAnnouncementBar from '../components/pricing/PricingAnnouncementBar';
import PricingTicker from '../components/pricing/PricingTicker';
import SectionClassified from '../components/pricing/SectionClassified';
import SectionAutopsy from '../components/pricing/SectionAutopsy';
import SectionDirtySecret from '../components/pricing/SectionDirtySecret';
import SectionBombshell from '../components/pricing/SectionBombshell';
import SectionDetonation from '../components/pricing/SectionDetonation';
import SectionCheckout from '../components/pricing/SectionCheckout';
import Footer from '../components/Footer';

type Market = 'us' | 'uk';

export default function PayPalPricingPage({ market }: { market: Market }) {
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const returning =
      params.has('payment_return') ||
      params.has('payment_intent_client_secret') ||
      params.get('payment_status') === 'success';
    if (returning) {
      setTimeout(() => {
        document.getElementById('checkout')?.scrollIntoView({ behavior: 'smooth' });
      }, 300);
    } else {
      window.scrollTo(0, 0);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add('visible');
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' },
    );
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [market]);

  const canonical = market === 'uk' ? '/uk-paypal' : '/paypal';
  const title =
    market === 'uk'
      ? 'UK Pricing - MatBoss Enrollment Engine'
      : 'Pricing — Enrollment Automation for Alameda Martial Arts Schools';
  const description =
    market === 'uk'
      ? 'Secure UK checkout for MatBoss enrollment automation. £197 per month plus a one-time £119 setup fee.'
      : 'MatBoss enrollment automation for Alameda martial arts schools. $197 per month plus a one-time $119 setup fee.';

  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title={title}
        description={description}
        canonical={canonical}
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: market === 'uk' ? 'UK Pricing' : 'Pricing', url: canonical },
        ]}
      />
      {market === 'us' && (
        <>
          <PricingAnnouncementBar />
          <PricingTicker />
          <SectionClassified />
          <div className="section-divider" />
          <SectionAutopsy />
          <div className="section-divider" />
          <SectionDirtySecret />
          <div className="section-divider" />
          <SectionBombshell />
          <div className="section-divider" />
          <SectionDetonation />
          <div className="section-divider" />
        </>
      )}
      <SectionCheckout plan={market} />
      <div className="section-divider" />
      <Footer />
    </div>
  );
}
