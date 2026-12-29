# Store listing — YATICORPX3

Text and answers to paste into Google Play Console and App Store Connect.
Build and upload steps are in [MOBILE.md](MOBILE.md) §6.

## Names and links

| | |
|---|---|
| App name (both stores) | YATICORPX3 |
| Package / bundle id | Android: com.yaticorp.x3 · iOS: com.yaticorp.lms |
| Category | Education |
| Price | Free, no in-app purchases, no ads |
| Privacy policy | https://learn.yaticorp.com/privacy |
| Terms | https://learn.yaticorp.com/terms |
| Support / marketing site | https://www.yaticorp.com |
| Play icon | `yaticorp-lms-student/store/play/icon-512.png` |
| Play feature graphic | `yaticorp-lms-student/store/play/feature-graphic-1024x500.png` |
| iOS icon | already in the Xcode project (`AppIcon-512@2x.png`, 1024×1024) |

## Short description (Play, max 80 characters)

Courses, mock interviews, career path, games and certificates for students.

## Subtitle (App Store, max 30 characters)

Learn, practise, get placed

## Full description (Play max 4000 characters; App Store "Description")

YATICORPX3 is the learning app for students whose college or organisation uses the YATICORPX3 Learning Management System. Sign in with your activation card and everything from the website is in your pocket.

LEARN
• Enrolled courses with videos, notes and quizzes
• Linguistic and IELTS practice with daily lessons and a placement test
• Writing, thesis and research-path guides, publications and recommendations
• Skills, methods and a personal roadmap

GET PLACED
• AI mock interviews that speak the questions and listen to your answers
• Interview practice sets, aptitude tests and detailed reports
• Jobs and scholarships, an ATS-friendly resume and a shareable Learning Bio

TAKE PART
• Competitions, quizzes and learning games with a weekly leaderboard
• Clubs, NCC/NSS, scout units and 360° activities with proof uploads
• Badges and verifiable certificates with their own verification page

PLAN
• A daily planner and calendar, attendance and department notices
• Earn XP and rewards as you learn

FOR TEACHERS, PARENTS AND STAFF
• Teachers follow their students' progress and mark activities
• Parents see their child's progress read-only
• Staff reach the admin console from the sign-in screen

Your data stays on your institution's YATICORPX3 server; the app uses your phone's own voice and speech recognition for the mock interview, and the microphone is used only while you are answering.

## What's new (first release)

First release of the YATICORPX3 app: the full learning platform, with the mock interview using your phone's voice and microphone.

## Keywords (App Store, max 100 characters)

LMS,learning,courses,interview,placement,career,aptitude,IELTS,quiz,college,student,certificate

## Permissions and why (both stores ask)

| Permission | Why | Required? |
|---|---|---|
| Microphone | The mock interview listens to spoken answers; the linguistic voice recorder records a practice clip that stays on the phone. | No — typed answers work without it |
| Speech recognition (iOS) | Turns spoken interview answers into text on the phone. | No |
| Camera | Scan the activation-card QR code; take a profile photo. | No — the number can be typed |
| Photos / files | Choose a profile photo or a document to upload; save downloaded certificates and badges. | No |
| Internet | Everything is loaded from the YATICORPX3 server over https. | Yes |

No location, contacts, calendar access, background work, tracking or advertising SDKs. Google Calendar/Drive connections open Google's own sign-in in the system browser and are stored on the server, not on the phone.

## Google Play — Data safety form

Data collected (all sent over https to the institution's server, tied to the student's account, required to use the app, not shared with third parties, deletable on request):

- Personal info: name, email address, phone number, student/card number, institution and department
- Photos: profile picture and documents the student chooses to upload (proofs, certificates)
- Audio: NOT collected — spoken interview answers are transcribed by the phone's own speech service and only the text is sent. The linguistic voice recorder keeps its recording on the phone.
- App activity: course progress, quiz and interview results, activity marks, XP and leaderboard rank
- App info and performance: crash and error logs (none sent in store builds)
- Device or other IDs: none

Security practices: data is encrypted in transit (https). Users can delete their account and its data in the app (profile menu → Delete my account) or at https://learn.yaticorp.com/delete-account — give this address in the "Delete account URL" field; see MOBILE.md §6.

Ads: none. Financial info, health info, messages, contacts, location, calendar: not collected.

## Google Play — other declarations

- Content rating (IARC questionnaire): Education/reference app; no violence, sexual content, gambling, or user-to-user open chat (competitions and clubs are within the institution). Expected rating: Everyone / PEGI 3.
- Target audience: 13+ (college students). Not designed for children.
- News app: no. COVID app: no. Government app: no. Financial features: none.
- Sensitive permissions: microphone and camera as in the table above (foreground only).
- Login for reviewers: give a test activation card number in the "App access" section; sign-in is by card number (and mobile number for teachers/parents), not email/password.

## App Store — App Privacy answers

Data types collected: Contact Info (name, email, phone), User Content (photos, documents), Identifiers (user/student ID), Usage Data (product interaction), Other (course progress and results). All "linked to the user", none "used for tracking". Audio data: not collected. Diagnostics: not collected.

## App Store — Review notes (paste into the Notes field)

YATICORPX3 is the mobile app of an institutional learning platform (learn.yaticorp.com). Students sign in with the activation card number their college gives them — use the demo card number below. The mock interview under Interview Prep uses the microphone and on-device speech recognition; tap "Use voice" and allow the microphone and speech recognition to try it, or answer by typing. Staff can open the admin console from the "Admin sign in" link on the sign-in screen (admin login below). Wallet points are reward points, not money: students earn them by learning or receive them from their institution, cannot buy them with money in the app or anywhere else, and cannot withdraw or exchange them for cash. Points are used only to unlock extra practice inside the app.

Demo student card number: ____________
Admin login: ____________

## Screenshots to take (on a phone running the release build)

1. Sign-in screen
2. Dashboard
3. A course lesson
4. Mock interview mid-answer
5. Career path / roadmap
6. Competitions leaderboard
7. Certificates / badges

Google Play: 2–8 phone screenshots, 9:16, 320–3840 px per side, PNG or JPG. App Store: 6.7" (1290×2796) and 6.5" (1284×2778) iPhone sets; 12.9" iPad (2048×2732) unless the app is set to iPhone-only.
