// Clinic details (from woodsclinic.online). Edit here to update the whole site.
/** WhatsApp chat link to the clinic with a message already filled in. */
export const waLink = (text) => `https://wa.me/919361692951${text ? `?text=${encodeURIComponent(text)}` : ''}`;

// The clinic's Google Business listing (it is listed on Google as "WOODS").
// For an exact link, open the listing on Google, press Share, copy the link and paste it in `reviews` below.
export const GOOGLE_PLACE = 'WOODS, Dr Mercy Thomas, New No 123, 2nd Trust Main Rd, Mandavelipakkam, Raja Annamalaipuram, Chennai 600028';

export const CLINIC = {
  name: 'Woods Clinic',
  phone: '+91 93616 92951',
  tel: 'tel:+919361692951',
  whatsappNumber: '919361692951',
  // Message already typed in when a visitor taps a WhatsApp button (they can edit it before sending)
  whatsappText: 'Hello Woods Clinic, I would like to know more about your treatments',
  get whatsapp() { return waLink(this.whatsappText); },
  address: 'New No. 123, 73, 2nd Trust Main Rd, Mandavelipakkam, Raja Annamalai Puram, Chennai, Tamil Nadu 600028',
  hours: 'Mon – Sat, 9:00 am – 9:30 pm',
  hoursShort: 'Mon – Sat, 9 am – 9:30 pm',
  instagram: 'https://instagram.com/dr.woodsclinic',
  youtube: 'https://youtube.com/@mercythomas7470',
  reviews: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(GOOGLE_PLACE),
  maps: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(GOOGLE_PLACE)
};

export const DOCTOR = {
  name: 'Dr Mercy Thomas',
  qual: 'BPT, DYT, MD (Acu)',
  roles: ['Certified Bach Flower Remedy practitioner', 'Physiotherapist', 'Acupuncturist', 'Yoga Therapist'],
  years: '18+'
};

// Site photos live in /client/public/images. Replace any file to change a photo,
// or paste a Cloudinary URL here instead.
export const IMG = {
  logo: '/images/logo.png',
  hero: '/images/hero-flowers.jpg',
  about: '/images/consultation.jpg',
  aboutPage: '/images/consultation-wide.jpg',
  featured: '/images/wellness-room.jpg',
  flowerBowl: '/images/flower-bowl.jpg',
  flowerHands: '/images/flower-hands.jpg',
  homeopathy: '/images/homeopathy.jpg',
  homeopathyConsult: '/images/homeopathy-consult.jpg',
  physio: '/images/physio.jpg',
  acupuncture: '/images/acupuncture.jpg',
  seed: '/images/seed-therapy.jpg',
  yoga: '/images/yoga.jpg',
  yogaCalm: '/images/yoga-calm.jpg',
  mind: '/images/calm-mind.jpg',
  sleep: '/images/sleep.jpg', // Pexels photo 3765109 (free licence)
  gut: '/images/gut.jpg',
  joint: '/images/joint.jpg',
  diabetes: '/images/diabetes.jpg',
  blogHero: '/images/yoga.jpg', // default Blog page banner (admin can replace it in Blog posts)
  doctor: '' // add Dr Mercy's photo here, e.g. '/images/dr-mercy.jpg'
};

export const SERVICES = [
  {
    slug: 'flower-medicine', main: true, title: 'Flower Medicine (Bach Remedy)', short: 'Flower Medicine',
    tag: 'Main service · Bach Remedy', img: IMG.flowerBowl, img2: IMG.flowerHands,
    alt: 'Fresh daisies floating in a bowl of water held in the hand',
    summary: 'Gentle flower essences, chosen by a certified Bach flower remedy practitioner, that work on emotions such as fear, anxiety, impatience and racing thoughts.',
    intro: 'Gentle flower essences that work on the mind and emotions, chosen for you by a certified Bach flower remedy practitioner at Woods Clinic, Chennai.',
    points: ['Stress, anxiety and low mood', 'Sleepless nights', 'Blood pressure linked to stress'],
    about: [
      'Bach flower remedies are a set of 38 flower essences developed by Dr Edward Bach in the 1930s. Each one is linked to an emotional state, such as fear, worry, impatience or low mood.',
      'At Woods Clinic, Dr Mercy Thomas, a certified Bach flower remedy practitioner, chooses a personal blend after understanding how you feel. The clinic uses flower remedies for concerns such as stress, anxiety, sleeplessness and blood pressure linked to stress.'
    ],
    boxTitle: 'Gentle and easy to take', boxText: 'Flower remedies are taken as a few drops, usually in water, as your practitioner advises.',
    helpTitle: 'Who it may help',
    help: ['Stress and anxiety', 'Fear and worry', 'Low mood', 'Sleepless nights and racing thoughts', 'Impatience and emotional strain', 'Blood pressure linked to stress'],
    steps: [['Consultation', 'Talk through how you feel and what is troubling you, online or at the clinic.'], ['Your personal blend', 'Your practitioner selects the flower remedies that match your emotional state.'], ['Review', 'Follow-up visits to see how you feel and adjust your blend.']],
    faqs: [['How many remedies are in a blend?', 'Usually a small number, chosen for how you feel right now. Your practitioner will explain your blend.'], ['Can I take flower remedies with my other medicines?', 'Flower remedies are used alongside your regular care. Tell your practitioner about every medicine you take, and keep taking what your doctor prescribed.'], ['Can I consult online?', 'Yes. Consultations are available online or at the clinic in Chennai.']],
    glance: [['Practitioner', 'Dr Mercy Thomas'], ['Certified in', 'Bach flower remedies'], ['Consultation', 'Online or offline'], ['Fee', '[Fee]']],
    note: 'Flower remedies are used alongside, not instead of, care from your regular doctor. In an emergency, call your local emergency number.',
    related: ['homeopathy', 'acupuncture']
  },
  {
    slug: 'homeopathy', main: true, title: 'Homeopathy', short: 'Homeopathy', tag: 'Main service', img: IMG.homeopathy, img2: IMG.homeopathyConsult,
    alt: 'Practitioner warmly greeting a smiling patient',
    summary: 'A whole-person approach: after a detailed consultation about your symptoms, emotions and lifestyle, a remedy is chosen for you individually.',
    intro: 'A whole-person approach that looks at your symptoms, emotions and lifestyle together, offered at Woods Clinic in Chennai.',
    points: ['Detailed, whole-person consultation', 'Remedies chosen for you individually', 'Works alongside your regular medical care'],
    about: [
      'Homeopathy is a system of medicine developed by Samuel Hahnemann in the late 18th century. Its remedies are prepared from plant, mineral and other sources and are highly diluted.',
      'A homeopathic consultation is detailed. Your practitioner asks about your symptoms, sleep, appetite, emotions and lifestyle before choosing a remedy for you as an individual.'
    ],
    boxTitle: 'Part of a holistic plan', boxText: 'Homeopathy can be combined with flower medicine, yoga therapy or physiotherapy, depending on your needs.',
    helpTitle: 'What to share at your consultation',
    help: ['Your main concern and how long you have had it', 'Any medicines you take now', 'Your sleep, appetite and energy', 'Recent stress or life changes'],
    steps: [['Detailed consultation', 'Your practitioner listens to your full health picture, online or at the clinic.'], ['Your remedy', 'A remedy is chosen for you individually, with clear advice on how to take it.'], ['Follow-up', 'Regular reviews to see how you are doing and adjust your plan.']],
    faqs: [['How long is the first consultation?', '[Answer from the clinic.]'], ['Can I take homeopathy with my other medicines?', 'Tell your practitioner about everything you take. Do not stop prescribed medicines without talking to your doctor.'], ['Can I consult online?', 'Yes. Consultations are available online or at the clinic.']],
    glance: [['Practitioner', '[Practitioner name]'], ['Qualification', '[e.g. BHMS]'], ['Consultation', 'Online or offline'], ['Fee', '[Fee]']],
    note: 'Homeopathy is used alongside, not instead of, care from your regular doctor. Do not stop prescribed medicines without talking to your doctor. In an emergency, call your local emergency number.',
    related: ['flower-medicine', 'physiotherapy']
  },
  {
    slug: 'physiotherapy', title: 'Physiotherapy', short: 'Physiotherapy', tag: 'Therapy', img: IMG.physio, img2: IMG.joint,
    alt: "Physiotherapist giving hands-on treatment to a patient's back",
    summary: 'Hands-on treatment and exercise for pain and movement.',
    intro: 'Hands-on treatment and guided exercise for joint and muscle pain, offered by Dr Mercy Thomas, a physiotherapist with 18+ years in the health field.',
    about: ['Physiotherapy uses hands-on techniques, movement and exercise to ease pain and help you move better.', 'At Woods Clinic it can be combined with acupuncture, acupressure, detox techniques and yoga therapy, depending on your condition.'],
    boxTitle: 'Exercises for home', boxText: 'You will be shown simple exercises to continue between sessions.',
    helpTitle: 'Conditions we see', help: ['Joint and muscle pain', 'Knee, shoulder and back pain', 'Muscle catch', 'Sciatica', 'Gout and rheumatoid arthritis', 'Recovery of movement'],
    steps: [['Assessment', 'Dr Mercy Thomas checks your pain, posture and movement.'], ['Treatment session', 'Hands-on treatment and guided exercise.'], ['Your care plan', 'A plan that may combine physiotherapy with acupuncture or yoga therapy.']],
    faqs: [['How many sessions will I need?', 'It depends on your condition. Your practitioner will explain after the assessment.'], ['What should I wear?', 'Loose, comfortable clothes.']],
    glance: [['Practitioner', 'Dr Mercy Thomas'], ['Available', 'At the clinic'], ['Consultation', 'Online or offline'], ['Session fee', '[Fee]']],
    note: 'Physiotherapy is used alongside, not instead of, care from your regular doctor. In an emergency, call your local emergency number.',
    related: ['acupuncture', 'yoga-therapy']
  },
  {
    slug: 'acupuncture', title: 'Acupuncture & Acupressure', short: 'Acupuncture & Acupressure', tag: 'Therapy', img: IMG.acupuncture, img2: IMG.acupuncture,
    alt: "Fine acupuncture needles along a patient's back",
    summary: 'Fine needles or finger pressure on points along the meridians.',
    intro: 'A gentle, time-tested therapy from traditional Chinese medicine, offered at Woods Clinic in Chennai as part of a holistic approach to your health.',
    about: ['Acupuncture uses very fine, sterile needles placed at specific points along the body\u2019s meridians, the energy pathways described in traditional Chinese medicine. Acupressure works on the same points using firm finger pressure instead of needles.', 'At Woods Clinic, Dr Mercy Thomas combines acupuncture and acupressure with detox techniques, physiotherapy and yoga therapy, choosing the treatment based on your condition.'],
    boxTitle: 'Needle-free option', boxText: 'If you would rather not have needles, acupressure or seed therapy can be used on the same points. Ask during your consultation.',
    helpTitle: 'Conditions we see', help: ['Joint and muscle pain', 'Knee, shoulder and back pain', 'Diabetes and blood pressure care', 'Respiratory problems', 'Insomnia and stress', 'Gastritis and gut problems'],
    steps: [['Consultation', 'Dr Mercy Thomas talks through your symptoms, history and goals, in clinic or online.'], ['Treatment session', 'Fine needles or finger pressure are applied to selected points while you rest comfortably.'], ['Your care plan', 'You receive a plan that may combine acupuncture with acupressure, yoga therapy or physiotherapy.']],
    faqs: [['Does acupuncture hurt?', 'The needles are very fine. Most people feel a light tingling or heaviness rather than pain. Tell your practitioner if anything feels uncomfortable.'], ['How many sessions will I need?', 'It depends on your condition. Your practitioner will explain after your consultation.'], ['Can I continue my current medicines?', 'Yes. Keep taking any medicines your doctor prescribed and tell your practitioner about them.']],
    glance: [['Practitioner', 'Dr Mercy Thomas'], ['Available', 'At the clinic'], ['Consultation', 'Online or offline'], ['Session fee', '[Fee]']],
    note: 'Acupuncture and acupressure are used alongside, not instead of, care from your regular doctor. In an emergency, call your local emergency number.',
    related: ['seed-therapy', 'physiotherapy']
  },
  {
    slug: 'seed-therapy', title: 'Seed Therapy', short: 'Seed Therapy', tag: 'Needle-free therapy', img: IMG.seed, img2: IMG.mind,
    alt: "Therapist applying pressure to points on a patient's foot",
    summary: 'Needle-free care on points of the hands and feet.',
    intro: 'A gentle, needle-free therapy that uses small natural seeds on points of the hands and feet. Offered at Woods Clinic in Chennai.',
    about: ['Seed therapy comes from Su Jok therapy, which treats the hands and feet as maps of the whole body. Small natural seeds are placed on selected correspondence points and held in place with a little tape.', 'Pressing the seeds gently through the day keeps stimulating those points between visits. Because there are no needles, seed therapy suits children, older patients and anyone who prefers a needle-free approach.'],
    boxTitle: 'Easy to continue at home', boxText: 'Once the seeds are placed, you can press them yourself between sessions. We show you how during your visit.',
    helpTitle: 'Who it may suit', help: ['People who prefer no needles', 'Children and older patients', 'Support for joint and muscle pain', 'Support for stress and sleep'],
    steps: [['Consultation', 'Your symptoms and history are discussed.'], ['Seed placement', 'Seeds are placed on selected points of the hands or feet.'], ['At home', 'You press the seeds gently through the day, as shown.']],
    faqs: [['Is it painful?', 'No. You feel light pressure on the points.'], ['How long do the seeds stay on?', 'Your practitioner will tell you how long to keep them.']],
    glance: [['Practitioner', 'Dr Mercy Thomas'], ['Needles', 'None'], ['Consultation', 'Online or offline'], ['Session fee', '[Fee]']],
    note: 'Seed therapy is used alongside, not instead of, care from your regular doctor.',
    related: ['acupuncture', 'flower-medicine']
  },
  {
    slug: 'yoga-therapy', title: 'Yoga Therapy', short: 'Yoga Therapy', tag: 'Therapy', img: IMG.yoga, img2: IMG.yogaCalm,
    alt: 'Two people practising yoga stretches and breathing',
    summary: 'Guided yoga and breathing, adapted to your needs.',
    intro: 'Guided yoga postures and breathing, adapted to your body and health needs by Dr Mercy Thomas, a qualified yoga therapist.',
    about: ['Yoga therapy uses gentle postures, breathing and relaxation, chosen for your condition rather than a general class.', 'It is often combined with physiotherapy, flower medicine or acupuncture as part of your care plan.'],
    boxTitle: 'At your own pace', boxText: 'Every practice is adapted to what your body can do today.',
    helpTitle: 'Who it may help', help: ['Stress and sleep problems', 'Back and neck stiffness', 'Breathing and respiratory support', 'Everyday wellbeing'],
    steps: [['Consultation', 'Your health, goals and limits are discussed.'], ['Guided practice', 'Postures and breathing adapted for you.'], ['Home practice', 'A short routine to continue at home.']],
    faqs: [['Do I need to be flexible?', 'No. The practice is adapted to you.'], ['Can I join online?', 'Yes, online sessions are available.']],
    glance: [['Practitioner', 'Dr Mercy Thomas'], ['Qualification', 'DYT'], ['Consultation', 'Online or offline'], ['Session fee', '[Fee]']],
    note: 'Yoga therapy is used alongside, not instead of, care from your regular doctor.',
    related: ['physiotherapy', 'flower-medicine']
  }
];

export const serviceBySlug = (slug) => SERVICES.find((s) => s.slug === slug);

export const CONDITIONS = [
  { name: 'Joint and Muscle Pain', img: IMG.joint, alt: "Therapist treating a patient's knee", text: 'Treatment aims to ease pain and restore movement, combining acupuncture and acupressure on the affected points with detox techniques and physiotherapy.', concerns: ['Knee pain', 'Joint pain', 'Shoulder pain', 'Back pain', 'Muscle catch', 'Gout', 'Rheumatoid arthritis'], help: ['Acupuncture', 'Acupressure', 'Detox techniques', 'Physiotherapy'], video: 'https://www.youtube.com/@mercythomas7470' },
  { name: 'Diabetes', img: IMG.diabetes, alt: 'Person checking blood sugar', text: 'Supportive care for diabetes alongside your regular medical treatment, combining acupuncture, acupressure and lifestyle advice.', concerns: ['Blood sugar support', 'Lifestyle and diet habits'], help: ['Acupuncture', 'Acupressure', 'Yoga therapy'] },
  { name: 'Blood Pressure', img: IMG.flowerHands, alt: 'Hands holding a glass with flowers', text: 'Support for blood pressure, especially when linked to stress, with flower medicine, acupuncture and breathing practice.', concerns: ['High blood pressure', 'Stress-related BP'], help: ['Flower medicine', 'Acupuncture', 'Yoga therapy'], video: 'https://www.youtube.com/watch?v=FW72DNhd85o' },
  { name: 'Respiratory Problems', img: IMG.yogaCalm, alt: 'Person practising calm breathing', text: 'Support for breathing problems with acupuncture, acupressure and breathing exercises.', concerns: ['Sinusitis', 'Asthma', 'Breathlessness'], help: ['Acupuncture', 'Acupressure', 'Yoga breathing'], video: 'https://www.youtube.com/watch?v=muUfWWFP6QU' },
  { name: 'Psychological Problems', img: IMG.mind, alt: 'Woman with eyes closed, breathing calmly', text: 'Gentle support for emotional wellbeing with Bach flower medicine, homeopathy and relaxation.', concerns: ['Stress', 'Anxiety', 'Fear and worry', 'Low mood'], help: ['Flower medicine', 'Homeopathy', 'Yoga therapy'], video: 'https://www.youtube.com/watch?v=WvQYWNsIAeI' },
  { name: 'Insomnia', img: IMG.sleep, alt: 'Woman sleeping peacefully on a pillow', text: 'Support for better sleep with flower remedies, acupressure and an evening routine.', concerns: ['Difficulty falling asleep', 'Waking at night', 'Racing thoughts'], help: ['Flower medicine', 'Acupressure', 'Yoga therapy'] },
  { name: 'Gastritis and Gut Problems', img: IMG.gut, alt: 'Person holding their stomach', text: 'Support for digestion with acupuncture, acupressure and advice on eating habits.', concerns: ['Gastritis', 'Acidity', 'Bloating'], help: ['Acupuncture', 'Acupressure', 'Lifestyle advice'], video: 'https://www.youtube.com/watch?v=mYTRj0sbAMg' },
  { name: 'Others', img: IMG.featured, alt: 'Calm wellness room', text: 'Woods Clinic also sees many other concerns. Ask during your consultation.', concerns: ['Vertigo', 'PCOD', 'Thyroid', 'Skin', 'Pregnancy issues', 'Kidney', 'Frequent urination', 'Piles', 'Fissures'], help: ['Holistic care plan'], video: 'https://www.youtube.com/watch?v=PaVflSOpILY' }
];

export const VIDEOS = [
  { id: 'FW72DNhd85o', title: 'Blood pressure and emotions' },
  { id: 'muUfWWFP6QU', title: 'Respiratory problems' },
  { id: 'WvQYWNsIAeI', title: 'Emotional and psychological health' },
  { id: 'mYTRj0sbAMg', title: 'Gut problems' },
  { id: 'PaVflSOpILY', title: 'Other health problems' }
];

export const TIME_SLOTS = ['9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '5 PM', '6 PM', '7 PM', '8 PM', '9 PM'];
