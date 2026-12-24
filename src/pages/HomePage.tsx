import { useEffect } from 'react';
import SEO from '../components/SEO';
import SiteNav from '../components/SiteNav';
import AnnouncementBar from '../components/AnnouncementBar';
import FOMOTicker from '../components/FOMOTicker';
import HeroSection from '../components/HeroSection';
import CallProofHero from '../components/CallProofHero';
import HomeDiagnostic from '../components/home/HomeDiagnostic';
import SectionNoShow from '../components/SectionNoShow';
import SectionAdminOverload from '../components/SectionAdminOverload';
import SectionRevenueMath from '../components/SectionRevenueMath';
import SectionAutomationDiscipline from '../components/SectionAutomationDiscipline';
import SectionCityAuthority from '../components/SectionCityAuthority';
import HomeNextSteps from '../components/home/HomeNextSteps';
import HomeFounderNote from '../components/home/HomeFounderNote';
import Footer from '../components/Footer';
import { HolidayBackdrop, HolidayTopper } from '../components/home/HolidayScene';
import { useHolidayLook } from '../lib/useHolidayLook';
import '../holiday.css';

export default function HomePage() {
  const look = useHolidayLook();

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
    <div className={`min-h-screen bg-dojo-black dojo-mat-bg${look ? ' relative isolate' : ''}`}>
      {look && <HolidayBackdrop look={look} />}
      <SEO
        title="Enrollment Automation for Martial Arts Schools"
        description="Parents call between 4 and 8pm — the exact hours you're on the mat. MatBoss answers in your school's name, handles the questions your front desk fields all week, and books the trial into your schedule while you teach. Book a free Leakage Diagnosis Call."
        canonical="/"
        breadcrumbs={[{ name: 'Home', url: '/' }]}
        faq={[
          {
            question: 'What happens when a parent calls while I am teaching?',
            answer:
              'MatBoss answers in your school\'s name, asks what they are looking for, answers the usual questions about ages, programs, pricing policy and the trial offer, and books a trial into your schedule. You get the transcript, the caller\'s name and number, and the booking.',
          },
          {
            question: 'Will it sound like a robot? Do parents know it is AI?',
            answer:
              'It tells callers it is an AI in the first sentence — that is disclosure, not a weakness, and it is required in a growing number of places. There is a live agent on the homepage: start a call and judge the voice yourself, which is the only honest way to answer this question.',
          },
          {
            question: 'Does it work with MindBody, Zen Planner, Kicksite or PushPress?',
            answer:
              'Yes, and where an integration is not live yet the agent captures the caller\'s details and preferred time and passes them to you or your front desk immediately, so nothing is lost while that connection is set up. Nothing about your current software gets ripped out.',
          },
          {
            question: 'Will it replace my front desk person?',
            answer:
              'No. It covers the hours no human can hold — during class, after close and at weekends — and hands anything that needs a person to a person. Your front desk keeps the tours, the card payments, the retention conversations and the relationships.',
          },
          {
            question: 'What if it cannot answer something?',
            answer:
              'It takes a message with the caller\'s name and number and texts you straight away. Anything unusual, sensitive or urgent routes to a human rather than being improvised, and every call is recorded and transcribed so you can check it.',
          },
          {
            question: 'How fast can we go live?',
            answer:
              'Days, not weeks. You fill in one intake form covering your schedule, programs by age, pricing policy, trial offer and the parent questions you answer most; we build it, run test calls on your number and get your sign-off. Billing starts when the phone is actually being answered, not when the paperwork is signed.',
          },
          {
            question: 'What does MatBoss cost?',
            answer:
              'It is published on the pricing page — less than one student per month, plus a one-time setup fee that covers learning your school. One recovered enrollment covers the year and everything after that is yours.',
          },
          {
            question: 'What if it does not work for us?',
            answer:
              'Month to month, cancel anytime, and the first-30-days commitment goes in writing. If your call volume or existing coverage means this would not pay for itself, we will tell you that on the free Leakage Diagnosis Call instead of selling you something.',
          },
          {
            question: 'Who is Ammar Alkheder?',
            answer:
              'Ammar Alkheder is the founder of MatBoss, enrollment automation built for martial arts schools. He built it to solve the lead-response problem every school has: calls that arrive while everyone is on the mat.',
          },
          {
            question: 'Does MatBoss work for BJJ, karate, Muay Thai, taekwondo and kids programs?',
            answer:
              'Yes. MatBoss works for any martial arts school that offers trial classes — BJJ, karate, taekwondo, MMA, Muay Thai, judo, boxing and kids programs — and it is built for martial arts schools only, so the agent already knows what a Little Dragons enquiry sounds like.',
          },
        ]}
      />
      <SiteNav />
      <AnnouncementBar christmas={look !== null} />
      <FOMOTicker />
      <div className="holiday-hero relative">
        {look && <HolidayTopper look={look} />}
        <CallProofHero />
        <HeroSection />
      </div>

      <div className="section-divider" />
      <HomeDiagnostic />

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
      <HomeNextSteps />

      <div className="section-divider" />
      <HomeFounderNote />

      <div className="section-divider" />
      <Footer />
    </div>
  );
}
