import { Link } from 'react-router-dom';
import useTitle from '../components/useTitle.js';
import { CLINIC } from '../data/site.js';

const UPDATED = '27 December 2026';

const SECTIONS = [
  {
    id: 'collect',
    title: 'Information we collect',
    body: (
      <>
        <p>When you book an appointment or contact us, we collect what you choose to give us:</p>
        <ul>
          <li><strong>Contact details:</strong> your name, phone number and, if you give it, your email address.</li>
          <li><strong>Appointment details:</strong> the service, preferred doctor, date and time, and whether you want an online or in-clinic visit.</li>
          <li><strong>Health information:</strong> your age, gender, the reason for your visit and any answers you give on the booking form. During your care, the clinic may also keep notes and reports (for example PDF test results) with your appointment.</li>
          <li><strong>Messages:</strong> what you send us by phone, WhatsApp or the booking form.</li>
        </ul>
        <p>We do not ask for payment card details on this website.</p>
      </>
    )
  },
  {
    id: 'use',
    title: 'How we use it',
    body: (
      <ul>
        <li>To arrange, confirm, reschedule and follow up on your appointments.</li>
        <li>To provide your treatment and keep a record of your care.</li>
        <li>To contact you about your appointment by phone, WhatsApp or email, including sending the link for an online consultation.</li>
        <li>To keep the website and our records secure.</li>
      </ul>
    )
  },
  {
    id: 'share',
    title: 'Who can see it',
    body: (
      <>
        <p>Your information can be seen only by the doctors and clinic staff who need it to look after you, through a password-protected admin portal. We do <strong>not</strong> sell your information or use it for advertising.</p>
        <p>We use a small number of trusted services to run the website:</p>
        <ul>
          <li><strong>Hosting and database:</strong> the website is hosted on Vercel and appointment records are stored in a MongoDB Atlas database, with access restricted to the clinic.</li>
          <li><strong>WhatsApp (Meta):</strong> if the clinic sends you a confirmation or message on WhatsApp, it is delivered through WhatsApp.</li>
          <li><strong>Google Meet:</strong> only if the clinic gives you a Google Meet link as a backup, and you choose to use it.</li>
        </ul>
        <p>We may share information if the law requires it, or with your permission (for example a referral to another doctor).</p>
      </>
    )
  },
  {
    id: 'video',
    title: 'Online video consultations',
    body: (
      <>
        <p>Video consultations happen in a private room on this website. Your camera and microphone are used only while you are in the call, and only after you allow them in your browser. The audio and video go directly between you and the doctor and are <strong>not recorded</strong> by the clinic. Chat messages in the call are not saved after the call ends.</p>
        <p>To help the call connect, the room briefly keeps your display name and connection details, which are deleted automatically within about 10 minutes. Your name is remembered in your own browser so you do not have to type it again.</p>
        <p>If you join through Google Meet instead, Google&rsquo;s privacy policy applies to that call.</p>
      </>
    )
  },
  {
    id: 'cookies',
    title: 'Cookies and your browser',
    body: (
      <>
        <p>Patients do not need an account, and we do not use advertising or tracking cookies. The website stores a few small settings in your browser (for example your name for video calls) and may save pages so they open faster or work offline if you install the app.</p>
        <p>Clinic staff who sign in get a secure login cookie, which is needed to keep them signed in.</p>
        <p>Some pages show content from other services, such as the Google Maps location map and YouTube videos. Those services may set their own cookies under their own privacy policies.</p>
      </>
    )
  },
  {
    id: 'keep',
    title: 'How long we keep it',
    body: <p>We keep appointment and care records for as long as they are needed to look after you and as required by law for medical records. When information is no longer needed, we delete it.</p>
  },
  {
    id: 'security',
    title: 'How we protect it',
    body: <p>The website uses an encrypted connection (HTTPS). The admin portal requires a password, each staff member sees only the areas they are permitted to, and reports are stored privately. No system is perfectly secure, but we take reasonable steps to protect your information.</p>
  },
  {
    id: 'rights',
    title: 'Your choices and rights',
    body: (
      <>
        <p>Under India&rsquo;s Digital Personal Data Protection Act, 2023, you can ask us to:</p>
        <ul>
          <li>tell you what information we hold about you;</li>
          <li>correct or update it;</li>
          <li>delete it, where we are not required to keep it;</li>
          <li>stop contacting you about anything other than your care.</li>
        </ul>
        <p>You can also withdraw your consent at any time. This does not affect anything done before you withdrew it. To make a request, contact us using the details below.</p>
      </>
    )
  },
  {
    id: 'children',
    title: 'Children',
    body: <p>Appointments for a child under 18 should be booked by a parent or guardian, who gives consent on the child&rsquo;s behalf.</p>
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>We may update this policy from time to time. The date at the top shows when it last changed.</p>
  }
];

export default function Privacy() {
  useTitle('Privacy Policy', 'How Woods Clinic collects, uses and protects your personal and health information.');
  return (
    <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / Privacy Policy</nav>
      <div style={{ maxWidth: 760, margin: '24px auto 0' }}>
        <h1 className="h1">Privacy Policy</h1>
        <p className="muted" style={{ marginTop: 10 }}>Last updated: {UPDATED}</p>
        <div className="prose legal" style={{ marginTop: 24 }}>
          <p>{CLINIC.name} (&ldquo;we&rdquo;, &ldquo;us&rdquo;) respects your privacy. This policy explains what information we collect when you use this website, book an appointment or have a consultation with us, and how we look after it.</p>
          <nav className="card legal-toc" aria-label="Contents">
            <strong>Contents</strong>
            <ol>{SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}<li><a href="#contact">Contact us</a></li></ol>
          </nav>
          {SECTIONS.map((s) => (
            <div key={s.id}>
              <h2 id={s.id}>{s.title}</h2>
              {s.body}
            </div>
          ))}
          <h2 id="contact">Contact us</h2>
          <p>For any question about your privacy or to make a request:</p>
          <ul>
            <li>Phone: <a href={CLINIC.tel}>{CLINIC.phone}</a></li>
            <li>WhatsApp: <a href={CLINIC.whatsapp} target="_blank" rel="noreferrer">message us</a></li>
            <li>Visit: {CLINIC.address}</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
