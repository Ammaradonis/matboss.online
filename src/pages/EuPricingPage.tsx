import { useEffect } from 'react';
import SEO from '../components/SEO';
import SectionCheckout from '../components/pricing/SectionCheckout';
import Footer from '../components/Footer';

export default function EuPricingPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' },
    );

    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title="EU Pricing - MatBoss Enrollment Engine"
        description="Secure EU checkout for MatBoss enrollment automation. €197 per month plus a one-time €119 setup fee."
        canonical="/eu-pricing"
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: 'EU Pricing', url: '/eu-pricing' },
        ]}
      />
      <SectionCheckout plan="eu" />
      <div className="section-divider" />
      <Footer />
    </div>
  );
}
