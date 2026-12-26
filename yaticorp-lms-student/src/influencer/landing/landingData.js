/**
 * What the creators' landing page shows (2026-12-12). Partner logos are the ones on x3.yaticorp.com, served from there.
 */
import { isIosApp } from '../../native/platform';

export const X3_SITE = 'https://x3.yaticorp.com';
const logo = (name, path, sector) => ({ name, src: X3_SITE + path, sector });

export const TECH_PARTNERS = [
    logo('Google', '/partners/google.svg'), logo('Microsoft', '/partners/microsoft.svg'), logo('NVIDIA', '/partners/nvidia.svg'),
    logo('OpenAI', '/partners/openai.svg'), logo('Claude', '/partners/claude.svg'), logo('Gemini', '/partners/gemini.svg'),
    logo('Google Cloud Partner', '/partners/google-cloud-partner.svg'), logo('Meta', '/partners/meta.svg'), logo('Intel', '/partners/intel.svg'),
    logo('IBM', '/partners/ibm.svg'), logo('Dell', '/partners/dell.svg'), logo('HP', '/partners/hp.svg'),
    logo('Lenovo', '/partners/lenovo.svg'), logo('Apple MacBook', '/partners/apple.svg'), logo('Cisco', '/partners/cisco.svg'),
    logo('ElevenLabs', '/partners/elevenlabs.svg?v=2'), logo('Google Play', '/partners/google-play.svg?v=2'), logo('Google EDLA certified devices', '/partners/google-edla.svg'),
    logo('Zoho', '/partners/zoho.svg'), logo('Razorpay', '/partners/razorpay.svg'), logo('Hikvision', '/partners/hikvision.svg'),
    logo('Epson', '/partners/epson.svg'), logo('Belkin', '/partners/belkin.svg'), logo('D-Link', '/partners/dlink.svg'),
    logo('AXA', '/partners/axa.svg'), logo('ISO 9001 certified', '/iso-9001.svg')
// The iPhone app never shows Google Play or Android marks (App Store guideline 2.3.10).
].filter((l) => !(isIosApp() && /Google Play|EDLA/.test(l.name)));

export const PRESS = [
    { name: 'The Times of India', src: '/assets/press/toi.svg' } /* its round TOI mark: the wide wordmark was unreadable at tile size */, logo('The Hindu', '/featured/hindu.svg'), logo('Zee News', '/featured/zee.svg'),
    logo('Deccan Herald', '/featured/deccanherald.svg'), logo('Bangalore Mirror', '/featured/bangaloremirror.svg'), logo('Vijaya Karnataka', '/featured/vk.png'),
    logo('Vijayavani', '/featured/vijayavani.jpg'), logo('Udayavani', '/featured/udayavani.svg'), logo('Hosa Digantha', '/featured/hosadiganta.png'),
    logo('Daijiworld', '/featured/daijiworld.jpg'), { ...logo('Headline Karnataka', '/featured/headlinekarnataka.png'), onDark: true /* white lettering: drawn in ink on the paper */ }, logo('Mangalore Meri Jaan', '/featured/mangalore-meri-jaan.png')
];

export const CLIENTS = [
    logo('Indian Navy', '/clients/indian-navy.png', 'Defence'), logo('Indian Air Force', '/clients/indian-air-force.png', 'Defence'),
    logo('Karnataka State Police', '/clients/karnataka-police.png', 'Public safety'), logo('Reliance Industries', '/clients/reliance.jpg', 'Industry'),
    logo('Tata', '/clients/tata.svg', 'Industry'), logo('ONGC MRPL', '/clients/mrpl.svg', 'Energy'),
    logo('Canara Bank', '/clients/canara.svg', 'Banking'), logo('Bank of Baroda', '/clients/bob.png', 'Banking'),
    logo('Airtel', '/clients/airtel.svg', 'Telecom'), logo('BSNL', '/clients/bsnl.png', 'Telecom'),
    logo('The Hutti Gold Mines Co. Ltd.', '/clients/hutti-gold-mines.png', 'Mining')
];

export const PRODUCTS = [
    { id: 'x3', name: 'X3 Kit', tag: 'Flagship', line: 'The Global X3 Card, AI Passport and AI Badge in one box: lifetime access to 50+ AI tools.', image: '/assets/x3-box.webp' },
    // Its logo's line: ಎಐ ತರಬೇತಿ: ಉದ್ಯೋಗ-ಉದ್ಯಮಕ್ಕೆ ನೇರ ಹಾದಿ ("AI training: a direct path to jobs and enterprise").
    { id: 'pragati', name: 'AI Pragati', tag: 'Pragati Patha', line: 'AI training: a direct path to jobs and enterprise.', image: '/assets/ai-pragati.jpg' },
    { id: 'card', name: 'AI Card', tag: 'Access', line: 'One card that unlocks AI learning. Register it once and every tool is yours.', image: '/assets/ai-card-front.jpg', back: '/assets/ai-card-back.jpg' }
];

export const STEPS = [
    { title: 'Register with Google', text: 'Use your Google account, then add your name, mobile number and a password.', needs: ['Google account', 'Mobile number'] },
    { title: 'Build your creator profile', text: 'Add your logo, link your Instagram and YouTube, and a few details about you.', needs: ['Logo', 'Instagram', 'YouTube'] },
    { title: 'Get approved', text: 'Our team reviews your profile. You can follow its status from your dashboard.', needs: ['Team review'] },
    { title: 'Quote, create, get paid', text: 'Pick a product, send your quote and publish your video. You are paid 15–30 days after it is verified.', needs: ['Quote', 'Script', 'Video', 'Payout'] }
];
