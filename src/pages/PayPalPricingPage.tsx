import { useEffect } from 'react';
import SEO from '../components/SEO';
import PricingAnnouncementBar from '../components/pricing/PricingAnnouncementBar';
import PricingTicker from '../components/pricing/PricingTicker';
import SectionClassified from '../components/pricing/SectionClassified';
import SectionAutopsy from '../components/pricing/SectionAutopsy';
import SectionDirtySecret from '../components/pricing/SectionDirtySecret';
import SectionBombshell from '../components/pricing/SectionBombshell';
import SectionDetonation from '../components/pricing/SectionDetonation';
import PayPalCheckout from '../components/paypal/PayPalCheckout';
import Footer from '../components/Footer';
import { PAYPAL_PRICING, type PayPalMarket } from '../lib/paypal';

export default function PayPalPricingPage({ market }: { market: PayPalMarket }) {
  const pricing = PAYPAL_PRICING[market];
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const returning = params.has('paypal_return') || params.has('paypal_cancel');
    if (returning) document.getElementById('checkout')?.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add('visible'); });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
    document.querySelectorAll('.reveal').forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [market]);

  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO title={market === 'uk' ? 'UK PayPal Pricing - MatBoss Enrollment Engine' : 'PayPal Pricing — Enrollment Automation for Alameda Martial Arts Schools'}
        description={`MatBoss enrollment automation with secure PayPal checkout. ${pricing.symbol}197 per month plus a one-time ${pricing.symbol}119 setup fee.`}
        canonical={pricing.path} breadcrumbs={[{ name: 'Home', url: '/' }, { name: market === 'uk' ? 'UK PayPal Pricing' : 'PayPal Pricing', url: pricing.path }]} />
      {market === 'us' && <>
        <PricingAnnouncementBar /><PricingTicker /><SectionClassified />
        <div className="section-divider" /><SectionAutopsy />
        <div className="section-divider" /><SectionDirtySecret />
        <div className="section-divider" /><SectionBombshell />
        <div className="section-divider" /><SectionDetonation />
        <div className="section-divider" />
      </>}
      <PayPalCheckout key={market} market={market} />
      <div className="section-divider" /><Footer />
    </div>
  );
}
