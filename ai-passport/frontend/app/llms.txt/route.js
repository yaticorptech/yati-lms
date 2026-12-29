import { SITE } from '../../lib/site';

// /llms.txt: a plain-text summary of the site for AI assistants and agents (ChatGPT, Claude, Perplexity, Gemini),
// in the llms.txt format (https://llmstxt.org). It says the same things the pages say, in clean text an agent can
// read without running scripts or looking at pictures. Keep it in step with the home page (markup/index.html):
// prices, what is in the kit, what it gives access to, and the FAQ.
export const dynamic = 'force-static';

const text = `# Yaticorp X3

> Yaticorp X3 is an AI learning kit for students and professionals in India, made by Yaticorp India Pvt Ltd (Bengaluru). One kit holds three things: the Global X3 Card, the X3 Passport and the X3 Badge. A one-time payment gives lifetime access to AI courses, 50+ AI tools, 20+ languages, a career roadmap and job preparation. A kit costs ₹5,000 (the MRP); coupon codes take their discount off each kit. Free delivery across India, no hidden charges.

## Prices

- One kit: ₹5,000 (the MRP), 100 years validity
- Packs of 2, 4, 5 or 10 kits cost ₹5,000 for each kit
- Discounts come only from coupon codes, taken off each kit
- One-time payment, no subscription and no hidden charges
- Free delivery anywhere in India
- Pay by UPI (Google Pay, PhonePe, Paytm), cards or net banking through Razorpay
- Rated 4.7 out of 5; also available on Amazon and Flipkart
- Order: ${SITE}/checkout

## What is in the kit

- Global X3 Card: the access card. Once registered to your account it unlocks lifetime access to 50+ AI tools and ₹1.5 lakh worth of learning: AI courses, 20+ languages, a career roadmap, job readiness, brain games and competitions.
- X3 Passport: a personal learning and achievement record. It records every certificate you earn, and each entry can be verified by scanning its QR code. It is not a government passport or travel document.
- X3 Badge: a pin badge with the X3 mark, worn to show you are a Yaticorp X3 learner.

## What it gives access to

- Build Your Dream Career: a clear roadmap from first lesson to dream job
- Learn AI, Basic to Advanced: a self-paced course in four levels (Basics, Prompting, Build, Advanced), with a certificate on completion
- Foundations of Artificial Intelligence: how AI works, learns and makes decisions
- AI Tools: work with tools such as ChatGPT and Gemini (50+ AI tools)
- Applied Artificial Intelligence: build practical AI projects
- Learn Data Analytics, Microsoft Power BI and Tableau: dashboards and data skills
- 20+ Languages: learn international languages
- Skill-Sharpening Games: 15 minutes of daily IQ games for memory, focus and logic (paused on exam days)
- Extra-Curricular Activities and Inter-College Competitions
- Build an ATS-Friendly Resume, Aptitude and IQ tests, Mock Interviews
- Apply to Jobs Globally
- No coding needed to start

## Certificate

Learners who complete the eligible learning requirements and the exam become eligible for a Government Certificate: a Technical Skill Certificate in Applied AI & Automation from CCTEK, Karnataka (Govt.) Polytechnic, Mangalore.

## Who it is for

- Students: AI and practical learning, career roadmap, languages, skill development, games and competitions, resume and interview preparation, job opportunities
- Working professionals: upgrade AI skills, explore AI tools, applied AI, productivity, data analytics
- Teachers: research path, plagiarism checking, student, activity and department management
- Schools, colleges and institutions: campus, student and teacher management, examinations, competitions, activities, fees, progress and certificates
- Parents: progress reports, attendance tracking, weekly activity summaries, certificates, performance alerts, school announcements, direct mentor communication, fee management

## FAQ

- What is in Yaticorp X3? The X3 Passport, the X3 Card and the X3 Badge.
- How much does it cost? ₹5,000 for a kit, once, with 100 years validity. A coupon code takes its discount off each kit.
- Is delivery free? Yes, across India.
- What if my kit arrives damaged or incomplete? Report it within 7 days and it is replaced or refunded. See the refund policy: ${SITE}/refund
- Is the X3 Passport a real passport? No. It is a learning and achievement record, not a government-issued passport, travel document or proof of nationality.
- How do I register? On the Yaticorp X3 platform, linking your details and your 12-digit card number to your account.
- How is a certificate verified? Scan the QR code on its passport page and enter the full document number (your card number + the certificate number, e.g. 240100011106-001) to see the original digital document.
- Do I need to know coding? No.

## Pages

- [Home](${SITE}/): the kit, what it includes, who it is for, reviews and FAQ
- [Order](${SITE}/checkout): choose the student or standard price and order
- [Gallery](${SITE}/gallery): photos of students and institutions with the kit
- [Contact](${SITE}/contact): support by phone, email and chat

## Policies

- [Refund policy](${SITE}/refund)
- [Shipping policy](${SITE}/shipping)
- [Terms](${SITE}/terms)
- [Privacy policy](${SITE}/privacy)
- [Data privacy](${SITE}/data-privacy)

## Company

- Yaticorp India Pvt Ltd, 1st Floor, 677, Suite 899, 13th Cross, Sector-1, HSR Layout, Bengaluru, Karnataka 560102, India
- Phone: +91 95354 40195
- Email: contact@yaticorp.com
- Instagram: https://www.instagram.com/yaticorp/
- LinkedIn: https://www.linkedin.com/company/yaticorp-india-pvt-ltd
- YouTube: https://www.youtube.com/@yaticorp-sg5bw
`;

export function GET() {
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
