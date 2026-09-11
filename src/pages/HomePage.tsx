import { useEffect } from 'react';
import SEO from '../components/SEO';
import AnnouncementBar from '../components/AnnouncementBar';
import FOMOTicker from '../components/FOMOTicker';
import HeroSection from '../components/HeroSection';
import SectionNoShow from '../components/SectionNoShow';
import SectionAdminOverload from '../components/SectionAdminOverload';
import SectionRevenueMath from '../components/SectionRevenueMath';
import SectionAutomationDiscipline from '../components/SectionAutomationDiscipline';
import SectionCityAuthority from '../components/SectionCityAuthority';
import Footer from '../components/Footer';

export default function HomePage() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );

    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-screen bg-dojo-black dojo-mat-bg">
      <SEO
        title="Enrollment Automation for Martial Arts Schools"
        description="Every missed call is a parent calling the next school. MatBoss answers immediately, books the trial, and follows up automatically, so martial arts schools stop losing students while they teach. Book a free Leakage Diagnosis Call."
        canonical="/"
        breadcrumbs={[{ name: 'Home', url: '/' }]}
        faq={[
          {
            question: 'What is MatBoss?',
            answer: 'MatBoss is enrollment automation for martial arts schools. It answers inquiries immediately, books trial classes, sends reminders, recovers no-shows, and follows up with leads, so owners can teach instead of chasing the phone.',
          },
          {
            question: 'Who is Ammar Alkheder?',
            answer: 'Ammar Alkheder is the founder of MatBoss. He built it to solve the lead-response problem martial arts schools face: calls that come in while everyone is on the mat.',
          },
          {
            question: 'Does MatBoss replace my front desk?',
            answer: "No. Keep your front desk. MatBoss handles the calls it can't get to (during class, after close, and on weekends) and plugs into the booking software you already use.",
          },
          {
            question: 'Does MatBoss work for BJJ, karate, Muay Thai, and kids programs?',
            answer: 'Yes. MatBoss works for any martial arts school that offers trial classes, including BJJ, karate, taekwondo, MMA, Muay Thai, judo, and kids programs.',
          },
          {
            question: 'What is the Enrollment Leakage Diagnosis?',
            answer: 'A free 30-minute call where we look at how your school handles calls and trial bookings, find where prospective students slip through, and show you how to close those gaps.',
          },
        ]}
      />
      <AnnouncementBar />
      <FOMOTicker />
      <HeroSection />

      <div className="section-divider" />
      <SectionNoShow />

      <div className="section-divider" />
      <SectionAdminOverload />

      <div className="section-divider" />
      <SectionRevenueMath />

      <div className="section-divider" />
      <SectionAutomationDiscipline />

      <div className="section-divider" />
      <SectionCityAuthority />

      <div className="section-divider" />
      <Footer />
    </div>
  );
}
