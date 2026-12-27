import { Link } from 'react-router-dom';
import LegalPage from '../components/LegalPage.jsx';
import { CLINIC } from '../data/site.js';

const UPDATED = '27 December 2026';

const SECTIONS = [
  {
    id: 'about',
    title: 'About these terms',
    body: <p>These terms apply when you use this website, book an appointment or have a consultation with {CLINIC.name}, either at the clinic or online. By using the website or booking with us, you agree to them. If you do not agree, please do not use the website.</p>
  },
  {
    id: 'emergency',
    title: 'Not for emergencies',
    body: <p><strong>This website and our online consultations are not for medical emergencies.</strong> If you or someone else needs urgent help, call <a href="tel:112">112</a> or <a href="tel:108">108</a>, or go to the nearest hospital straight away.</p>
  },
  {
    id: 'care',
    title: 'Our care',
    body: (
      <>
        <p>Woods Clinic offers Bach flower medicine and homeopathy, supported by physiotherapy, acupuncture and acupressure, seed therapy and yoga therapy. These are holistic and complementary approaches. Results differ from person to person, and we cannot promise a particular outcome.</p>
        <p>Please tell the doctor about your health conditions, medicines and allergies, so that your care is safe. Do not stop or change medicines prescribed by another doctor without speaking to them first.</p>
      </>
    )
  },
  {
    id: 'booking',
    title: 'Booking appointments',
    body: (
      <>
        <p>A booking made on this website is a <strong>request</strong>. Your appointment is confirmed only when the clinic contacts you to confirm it. If the time you chose is not available, we will suggest another time.</p>
        <p>Please give your correct name and phone number so that we can reach you. If you book for someone else, such as a child or a family member, you confirm that you are allowed to share their details. Appointments for anyone under 18 should be booked by a parent or guardian.</p>
      </>
    )
  },
  {
    id: 'changes',
    title: 'Changing or cancelling',
    body: <p>If you cannot come, please let us know as early as possible by phone or WhatsApp, so the time can be given to another patient. The clinic may also need to change or cancel an appointment, for example if the doctor is unavailable. If that happens, we will contact you to arrange another time.</p>
  },
  {
    id: 'online',
    title: 'Online consultations',
    body: (
      <>
        <p>For an online consultation you need a phone or computer with a camera, a microphone and a stable internet connection. Please join from a quiet, private place. The link is personal to your appointment; please do not share it with others.</p>
        <p>Some conditions need an in-person examination. If the doctor feels an online consultation is not suitable, they may ask you to visit the clinic. If the video call does not work, the clinic may continue by phone or by another video link such as Google Meet.</p>
      </>
    )
  },
  {
    id: 'fees',
    title: 'Fees',
    body: <p>Consultation and treatment fees are explained by the clinic when your appointment is confirmed or at your visit. This website does not take payments.</p>
  },
  {
    id: 'information',
    title: 'Information on this website',
    body: <p>The articles, videos and other information on this website are for general education only. They are not medical advice for you personally and are not a replacement for a consultation. Always speak to a qualified doctor about your own health.</p>
  },
  {
    id: 'use',
    title: 'Using the website',
    body: (
      <>
        <p>Please use the website only for its intended purpose. Do not send false bookings, try to access the staff area without permission, or disrupt the website.</p>
        <p>The text, photographs, logo and videos on this website belong to {CLINIC.name} or are used with permission. Do not copy or reuse them without our written permission. Links to other websites, such as Google Maps, YouTube, Instagram or WhatsApp, are provided for convenience; we are not responsible for their content.</p>
      </>
    )
  },
  {
    id: 'liability',
    title: 'Our responsibility',
    body: <p>We take care to keep the website accurate and working, but we cannot promise that it will always be available or free of errors. As far as the law allows, we are not responsible for any loss caused by using the website or relying on its general information. Nothing in these terms limits any right you have under Indian law, including as a consumer.</p>
  },
  {
    id: 'privacy',
    title: 'Your privacy',
    body: <p>How we collect and protect your information is explained in our <Link to="/privacy-policy">Privacy Policy</Link>.</p>
  },
  {
    id: 'law',
    title: 'Law and changes',
    body: <p>These terms are governed by the laws of India, and the courts of Chennai, Tamil Nadu have jurisdiction. We may update these terms from time to time; the date at the top shows when they last changed.</p>
  }
];

export default function Terms() {
  return (
    <LegalPage
      title="Terms and Conditions"
      description="The terms for using the Woods Clinic website, booking appointments and online consultations."
      updated={UPDATED}
      intro={<p>Please read these terms before booking an appointment or using this website. They explain how bookings and consultations work at {CLINIC.name}.</p>}
      sections={SECTIONS}
      other={{ to: '/privacy-policy', label: 'Privacy Policy' }}
    />
  );
}
