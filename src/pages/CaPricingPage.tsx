import { useEffect } from 'react';
import SEO from '../components/SEO';
import SectionCheckout from '../components/pricing/SectionCheckout';
import Footer from '../components/Footer';

export default function CaPricingPage() {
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
        title="Canadian Pricing - MatBoss Enrollment Engine"
        description="Secure Canadian checkout for MatBoss enrollment automation. C$275 per month plus a one-time C$166 setup fee."
        canonical="/ca-pricing"
        breadcrumbs={[
          { name: 'Home', url: '/' },
          { name: 'Canadian Pricing', url: '/ca-pricing' },
        ]}
      />
      <SectionCheckout plan="ca" />
      <div className="section-divider" />
      <Footer />
    </div>
  );
}
