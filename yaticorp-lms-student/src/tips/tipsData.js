/**
 * Tips & Tricks (2026-12-07, the user: "tips and tricks about everything — AI tools and apps with a link to each,
 * keyboard shortcuts — productive and useful"). Written here, kept short: what a tool is for, one way to get more
 * from it, and its address. No outside service is asked for anything; the links open the tool's own site.
 *
 * `free`: 'Free' (free to use), 'Free plan' (a free plan, more on a paid one) or 'Paid'.
 */

/** AI tools and apps, by what a student would use them for. */
export const AI_GROUPS = [
    {
        id: 'chat', title: 'AI assistants', note: 'Ask anything, explain a topic, plan, write and check your work.',
        tools: [
            { name: 'ChatGPT', url: 'https://chatgpt.com', free: 'Free plan', use: 'Explanations, essays, plans and code, by chat or voice.', tip: 'Say who it should be: "You are my maths tutor. Ask me one question at a time."' },
            { name: 'Claude', url: 'https://claude.ai', free: 'Free plan', use: 'Long documents, careful writing and coding help.', tip: 'Upload a PDF of your notes and ask: "Make 10 exam questions from this, with answers at the end."' },
            { name: 'Gemini', url: 'https://gemini.google.com', free: 'Free plan', use: "Google's assistant; works with Gmail, Docs and Drive.", tip: 'Ask it to summarise a long YouTube lecture from its link.' },
            { name: 'Microsoft Copilot', url: 'https://copilot.microsoft.com', free: 'Free plan', use: 'Chat, web answers with sources, and pictures.', tip: 'Built into Edge and Windows: press Win + C (or the Copilot key) to open it.' },
            { name: 'Perplexity', url: 'https://www.perplexity.ai', free: 'Free plan', use: 'Search engine that answers with sources you can check.', tip: 'Best for facts and current events: open the sources before you trust the answer.' },
            { name: 'Meta AI', url: 'https://www.meta.ai', free: 'Free', use: 'Inside WhatsApp, Instagram and Messenger.', tip: 'In WhatsApp, tap the blue-ring icon to ask without leaving the app.' },
            { name: 'DeepSeek', url: 'https://chat.deepseek.com', free: 'Free', use: 'Strong at maths, reasoning and code.', tip: 'Turn on its thinking mode for step-by-step problem solving.' },
            { name: 'Grok', url: 'https://grok.com', free: 'Free plan', use: 'Assistant from xAI with up-to-date web answers.', tip: 'Ask for sources and open them before you quote anything.' },
            { name: 'Le Chat (Mistral)', url: 'https://chat.mistral.ai', free: 'Free plan', use: 'A fast European AI assistant.', tip: 'Try the same hard question in two assistants and compare the answers.' }
        ]
    },
    {
        id: 'study', title: 'Study and research', note: 'Understand faster, revise better, find good sources.',
        tools: [
            { name: 'NotebookLM', url: 'https://notebooklm.google.com', free: 'Free', use: 'Answers only from the notes and PDFs you upload.', tip: 'Turn your notes into an "Audio Overview" podcast and listen while travelling.' },
            { name: 'Khan Academy', url: 'https://www.khanacademy.org', free: 'Free', use: 'Free lessons and practice from school to college.', tip: 'Do the practice sets, not only the videos: that is where it sticks.' },
            { name: 'Wolfram Alpha', url: 'https://www.wolframalpha.com', free: 'Free plan', use: 'Exact answers for maths, science and units.', tip: 'Type the question in plain words: "integrate x^2 sin x".' },
            { name: 'Photomath', url: 'https://photomath.com', free: 'Free plan', use: 'Point the camera at a maths problem for step-by-step help.', tip: 'Cover the steps, try it yourself, then check.' },
            { name: 'Google Lens', url: 'https://lens.google', free: 'Free', use: 'Search what you see: text, plants, problems, products.', tip: 'Copy text from a printed page straight into your notes.' },
            { name: 'Consensus', url: 'https://consensus.app', free: 'Free plan', use: 'Answers from research papers, with the papers listed.', tip: 'Good for projects: ask a yes/no question and see what studies say.' },
            { name: 'Quizlet', url: 'https://quizlet.com', free: 'Free plan', use: 'Flashcards and quick tests.', tip: 'Make cards for formulas and definitions; review a few every day.' },
            { name: 'Anki', url: 'https://apps.ankiweb.net', free: 'Free', use: 'Flashcards that come back just before you forget them.', tip: 'Ten minutes a day beats three hours the night before.' },
            { name: 'Google Scholar', url: 'https://scholar.google.com', free: 'Free', use: 'Search research papers, theses and books.', tip: 'Click "Cite" under a result to copy the reference in APA or MLA.' },
            { name: 'Zotero', url: 'https://www.zotero.org', free: 'Free', use: 'Saves your sources and makes the reference list for you.', tip: 'Add the browser button: one click saves a paper with all its details.' },
            { name: 'Desmos', url: 'https://www.desmos.com/calculator', free: 'Free', use: 'Draws graphs of any equation instantly.', tip: 'Add a slider (type "a" in an equation) to see how a graph changes.' },
            { name: 'GeoGebra', url: 'https://www.geogebra.org', free: 'Free', use: 'Geometry, graphs, 3D and a calculator in one.', tip: 'Great for checking geometry and calculus answers visually.' },
            { name: 'Elicit', url: 'https://elicit.com', free: 'Free plan', use: 'Finds research papers and summarises what they found.', tip: 'Ask a research question and get a table of papers to read for your literature review.' },
            { name: 'SciSpace', url: 'https://scispace.com', free: 'Free plan', use: 'Explains hard research papers in simple words.', tip: 'Select a confusing paragraph and ask it to explain with an example.' },
            { name: 'Semantic Scholar', url: 'https://www.semanticscholar.org', free: 'Free', use: 'Free AI-powered search of scientific papers.', tip: 'Read the one-line "TLDR" under each paper to decide quickly if it is useful.' },
            { name: 'Connected Papers', url: 'https://www.connectedpapers.com', free: 'Free plan', use: 'Shows a map of papers related to one paper.', tip: 'Start from one good paper to find the important ones around it.' }
        ]
    },
    {
        id: 'writing', title: 'Writing and languages', note: 'Clear, correct English and quick translation.',
        tools: [
            { name: 'Grammarly', url: 'https://www.grammarly.com', free: 'Free plan', use: 'Fixes grammar and spelling as you type.', tip: 'Add the browser extension so it checks emails and forms too.' },
            { name: 'QuillBot', url: 'https://quillbot.com', free: 'Free plan', use: 'Paraphrase, shorten and check grammar.', tip: 'Use it to say your own idea more simply, not to copy someone else\'s.' },
            { name: 'Google Translate', url: 'https://translate.google.com', free: 'Free', use: 'Text, voice, camera and whole documents.', tip: 'Download a language in the app to translate without internet.' },
            { name: 'DeepL', url: 'https://www.deepl.com', free: 'Free plan', use: 'Natural-sounding translation between many languages.', tip: 'Click a word in the result to see other ways to say it.' },
            { name: 'Google Docs voice typing', url: 'https://docs.google.com', free: 'Free', use: 'Speak and it types, in English and Indian languages.', tip: 'Tools → Voice typing. Say "period" or "new line" to punctuate.' },
            { name: 'Hemingway Editor', url: 'https://hemingwayapp.com', free: 'Free', use: 'Highlights long, hard-to-read sentences.', tip: 'Aim for short sentences in emails and reports: easier to read, more convincing.' },
            { name: 'Duolingo', url: 'https://www.duolingo.com', free: 'Free plan', use: 'A few minutes a day of a new language.', tip: 'Or keep learning languages here in Multilingo.' }
        ]
    },
    {
        id: 'design', title: 'Presentations and design', note: 'Slides, posters and pictures in minutes.',
        tools: [
            { name: 'Canva', url: 'https://www.canva.com', free: 'Free plan', use: 'Posters, slides, résumés and social posts from templates.', tip: 'Students and teachers can apply for Canva Education for free.' },
            { name: 'Gamma', url: 'https://gamma.app', free: 'Free plan', use: 'Makes a slide deck from a short description.', tip: 'Paste your outline, then edit: never present slides you have not read.' },
            { name: 'Microsoft Designer', url: 'https://designer.microsoft.com', free: 'Free plan', use: 'Pictures and designs from a sentence.', tip: 'Describe style, colours and size: "flat poster, blue and white, A4".' },
            { name: 'Adobe Firefly', url: 'https://firefly.adobe.com', free: 'Free plan', use: 'Make or edit pictures with AI.', tip: 'Use "Generative fill" to remove things from a photo.' },
            { name: 'remove.bg', url: 'https://www.remove.bg', free: 'Free plan', use: 'Removes a photo\'s background in seconds.', tip: 'Handy for a clean profile or résumé photo.' },
            { name: 'Figma', url: 'https://www.figma.com', free: 'Free plan', use: 'Design apps, websites and posters; work together live.', tip: 'Students get Figma Education free: good for UI/UX portfolios.' },
            { name: 'Napkin AI', url: 'https://www.napkin.ai', free: 'Free plan', use: 'Turns your text into diagrams and visuals.', tip: 'Paste a paragraph from your report and pick a diagram for your slides.' },
            { name: 'Excalidraw', url: 'https://excalidraw.com', free: 'Free', use: 'Quick hand-drawn style diagrams in the browser.', tip: 'Great for flowcharts and system diagrams in projects.' },
            { name: 'Adobe Express', url: 'https://www.adobe.com/express', free: 'Free plan', use: 'Posters, reels and logos from templates, with AI.', tip: 'Its quick actions remove backgrounds and resize images in one click.' },
            { name: 'draw.io', url: 'https://app.diagrams.net', free: 'Free', use: 'Flowcharts, ER diagrams and UML for projects.', tip: 'Save straight to Google Drive; export as PNG for your report.' }
        ]
    },
    {
        id: 'media', title: 'Video, audio and notes', note: 'Edit videos, record and transcribe.',
        tools: [
            { name: 'CapCut', url: 'https://www.capcut.com', free: 'Free plan', use: 'Easy video editing with auto captions.', tip: 'Auto captions make your project videos easier to follow.' },
            { name: 'Otter.ai', url: 'https://otter.ai', free: 'Free plan', use: 'Records and writes down lectures and meetings.', tip: 'Ask your teacher before recording a class.' },
            { name: 'ElevenLabs', url: 'https://elevenlabs.io', free: 'Free plan', use: 'Natural voice-overs from text.', tip: 'Good for presentation voice-overs; never copy a real person\'s voice.' },
            { name: 'Descript', url: 'https://www.descript.com', free: 'Free plan', use: 'Edit a video by editing its written transcript.', tip: 'Removes "um" and "uh" in one click.' },
            { name: 'Clipchamp', url: 'https://clipchamp.com', free: 'Free plan', use: 'Simple video editor in the browser (built into Windows).', tip: 'Use its free templates for project and event videos.' },
            { name: 'Loom', url: 'https://www.loom.com', free: 'Free plan', use: 'Record your screen and face to explain something.', tip: 'Record a 2-minute demo of your project to share with recruiters.' },
            { name: 'OBS Studio', url: 'https://obsproject.com', free: 'Free', use: 'Record or stream your screen in high quality.', tip: 'Free and without a watermark: good for tutorials.' },
            { name: 'Suno', url: 'https://suno.com', free: 'Free plan', use: 'Makes a song from a description.', tip: 'Fun for a fest promo or a jingle; check the plan\'s rules before using it publicly.' },
            { name: 'Audacity', url: 'https://www.audacityteam.org', free: 'Free', use: 'Record and clean up audio on a computer.', tip: 'Use "Noise Reduction" to remove background hum from a voice-over.' }
        ]
    },
    {
        id: 'code', title: 'Coding', note: 'Learn, write and run code.',
        tools: [
            { name: 'GitHub Copilot', url: 'https://github.com/features/copilot', free: 'Free plan', use: 'Suggests code as you type in VS Code.', tip: 'Verified students get it free through GitHub Education.' },
            { name: 'Google Colab', url: 'https://colab.research.google.com', free: 'Free plan', use: 'Run Python in the browser, no setup.', tip: 'Great for data science and machine-learning practice.' },
            { name: 'Replit', url: 'https://replit.com', free: 'Free plan', use: 'Write and run code in any language online.', tip: 'Share a link to your project instead of sending files.' },
            { name: 'freeCodeCamp', url: 'https://www.freecodecamp.org', free: 'Free', use: 'Free coding courses with certificates.', tip: 'Build the projects: they are what you show in interviews.' },
            { name: 'Cursor', url: 'https://cursor.com', free: 'Free plan', use: 'A code editor with AI that understands your whole project.', tip: 'Ask it to explain code before you change it.' },
            { name: 'LeetCode', url: 'https://leetcode.com', free: 'Free plan', use: 'Coding problems asked in tech interviews.', tip: 'Do the easy ones by topic first: arrays, strings, then hashing.' },
            { name: 'HackerRank', url: 'https://www.hackerrank.com', free: 'Free', use: 'Coding practice and skill certificates.', tip: 'Its free skill certificates look good on a LinkedIn profile.' },
            { name: 'GitHub', url: 'https://github.com', free: 'Free plan', use: 'Keep your code online and show it to employers.', tip: 'Students get free tools through the GitHub Student Developer Pack.' },
            { name: 'W3Schools', url: 'https://www.w3schools.com', free: 'Free', use: 'Short, simple tutorials for HTML, CSS, SQL, Python and more.', tip: 'Use "Try it yourself" to run every example in the browser.' }
        ]
    },
    {
        id: 'career', title: 'Career and jobs', note: 'Résumés, interviews and profiles.',
        tools: [
            { name: 'LinkedIn', url: 'https://www.linkedin.com', free: 'Free plan', use: 'Your professional profile and job search.', tip: 'A clear photo and a one-line headline ("BCA student | Python | Data") get more views.' },
            { name: 'Interview Warmup', url: 'https://grow.google/certificates/interview-warmup/', free: 'Free', use: 'Google\'s free tool to practise interview answers aloud.', tip: 'Also try the mock interviews in Job Preparation, here in the app.' },
            { name: 'Naukri', url: 'https://www.naukri.com', free: 'Free plan', use: 'India\'s large job portal.', tip: 'Update your profile every week: fresh profiles appear higher.' },
            { name: 'NPTEL', url: 'https://nptel.ac.in', free: 'Free', use: 'IIT and IISc courses; certificates after an exam.', tip: 'Many colleges give credit for NPTEL certificates.' },
            { name: 'SWAYAM', url: 'https://swayam.gov.in', free: 'Free', use: 'Government of India\'s free online courses.', tip: 'Search by your subject: many courses count for college credit.' },
            { name: 'Internshala', url: 'https://internshala.com', free: 'Free plan', use: 'Internships and fresher jobs across India.', tip: 'Write a fresh 3-line cover note for each application, not a copy.' },
            { name: 'National Career Service', url: 'https://www.ncs.gov.in', free: 'Free', use: 'Government of India\'s job and career portal.', tip: 'Free job fairs and counselling are listed here.' },
            { name: 'Coursera', url: 'https://www.coursera.org', free: 'Free plan', use: 'University and company courses with certificates.', tip: 'Choose "Audit" to watch most courses free; financial aid is available.' },
            { name: 'Google Skillshop / Grow', url: 'https://grow.google', free: 'Free plan', use: 'Google\'s free digital skills courses.', tip: 'Free certificates in Google Ads and Analytics help for marketing jobs.' },
            { name: 'Unstop', url: 'https://unstop.com', free: 'Free', use: 'Competitions, hackathons, quizzes and internships for students.', tip: 'Case competitions and hackathons here make strong résumé points.' },
            { name: 'Apna', url: 'https://apna.co', free: 'Free', use: 'Local and fresher jobs across Indian cities.', tip: 'Fill your skills and languages fully: it matches jobs from them.' },
            { name: 'Glassdoor', url: 'https://www.glassdoor.co.in', free: 'Free', use: 'Company reviews, salaries and interview questions.', tip: 'Read the "Interviews" tab of a company before you go.' },
            { name: 'Overleaf', url: 'https://www.overleaf.com', free: 'Free plan', use: 'Write a neat résumé or report in LaTeX online.', tip: 'Pick a résumé template from its gallery and just fill it in.' }
        ]
    },
    {
        id: 'focus', title: 'Planning and focus', note: 'Notes, to-do lists and fewer distractions.',
        tools: [
            { name: 'Notion', url: 'https://www.notion.so', free: 'Free plan', use: 'Notes, to-do lists and plans in one place.', tip: 'Start from a free "student planner" template.' },
            { name: 'Google Keep', url: 'https://keep.google.com', free: 'Free', use: 'Quick notes, lists and reminders on every device.', tip: 'Take a photo of the board, then "Grab image text".' },
            { name: 'Todoist', url: 'https://todoist.com', free: 'Free plan', use: 'A simple to-do list that understands dates.', tip: 'Type "Submit project every Friday" and it repeats by itself.' },
            { name: 'Forest', url: 'https://www.forestapp.cc', free: 'Free plan', use: 'Grows a tree while you stay off your phone.', tip: 'Set 25 minutes and study until the tree has grown.' },
            { name: 'Google Calendar', url: 'https://calendar.google.com', free: 'Free', use: 'Exams, classes and deadlines with reminders.', tip: 'Set two reminders for exams: one a week before, one the day before.' },
            { name: 'Microsoft To Do', url: 'https://to-do.office.com', free: 'Free', use: 'A clean daily to-do list on phone and laptop.', tip: 'Use "My Day" each morning to pick only today\'s tasks.' },
            { name: 'Obsidian', url: 'https://obsidian.md', free: 'Free', use: 'Notes that link to each other, saved on your device.', tip: 'Link related topics with [[ ]] to build your own knowledge map.' },
            { name: 'Trello', url: 'https://trello.com', free: 'Free plan', use: 'Boards and cards to plan group projects.', tip: 'Columns "To do · Doing · Done" keep a team project on track.' },
            { name: 'Digital Wellbeing / Screen Time', url: 'https://wellbeing.google', free: 'Free', use: 'See and limit your phone time (built into Android and iPhone).', tip: 'Set a daily limit on your most distracting app.' }
        ]
    },
    {
        id: 'learnai', title: 'Learn AI itself', note: 'Understand how AI works and build simple AI, free.',
        tools: [
            { name: 'Elements of AI', url: 'https://www.elementsofai.com', free: 'Free', use: 'A free beginner course on what AI is, with a certificate.', tip: 'No maths or coding needed: a good first step for any student.' },
            { name: 'Kaggle Learn', url: 'https://www.kaggle.com/learn', free: 'Free', use: 'Short hands-on courses: Python, machine learning, SQL.', tip: 'Then enter a beginner Kaggle competition to practise on real data.' },
            { name: 'Teachable Machine', url: 'https://teachablemachine.withgoogle.com', free: 'Free', use: 'Train an AI on pictures, sounds or poses, with no code.', tip: 'A fun mini-project: teach it to tell two objects apart with your webcam.' },
            { name: 'Google AI Studio', url: 'https://aistudio.google.com', free: 'Free plan', use: 'Try Google\'s Gemini models and get an API key to build apps.', tip: 'Use it to add AI to your college project.' },
            { name: 'Hugging Face', url: 'https://huggingface.co', free: 'Free plan', use: 'Thousands of free AI models and demos to try.', tip: 'Open "Spaces" to try AI demos in the browser.' },
            { name: 'fast.ai', url: 'https://course.fast.ai', free: 'Free', use: 'A practical deep-learning course for coders.', tip: 'Run the lessons free on Kaggle or Google Colab.' }
        ]
    },
    {
        id: 'learnapps', title: 'Free learning platforms', note: 'Courses and lessons from school level to university.',
        tools: [
            { name: 'DIKSHA', url: 'https://diksha.gov.in', free: 'Free', use: 'Government of India\'s learning platform, in many Indian languages.', tip: 'Scan the QR code in an NCERT book to open its lesson.' },
            { name: 'National Digital Library', url: 'https://ndl.iitkgp.ac.in', free: 'Free', use: 'Millions of books, papers and lectures, from IIT Kharagpur.', tip: 'Register free with your college to read more.' },
            { name: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu', free: 'Free', use: 'Full MIT courses with notes, videos and exams.', tip: 'Use their problem sets to go deeper than your syllabus.' },
            { name: 'edX', url: 'https://www.edx.org', free: 'Free plan', use: 'Courses from Harvard, MIT and other universities.', tip: 'Choose the free "audit" option to learn without paying.' },
            { name: 'Brilliant', url: 'https://brilliant.org', free: 'Free plan', use: 'Learn maths, science and coding by solving puzzles.', tip: 'A few problems a day keeps your problem-solving sharp.' },
            { name: 'Great Learning Academy', url: 'https://www.mygreatlearning.com/academy', free: 'Free', use: 'Free short courses with certificates in tech and business.', tip: 'Pick courses that match the job you want and add them to LinkedIn.' },
            { name: 'YouTube', url: 'https://www.youtube.com', free: 'Free', use: 'Free lectures on everything.', tip: 'Play at 1.25×, turn on captions, and use the chapters to jump to a topic.' }
        ]
    },
    {
        id: 'office', title: 'Free Google and Microsoft apps', note: 'Everything for assignments, free in the browser.',
        tools: [
            { name: 'Google Docs, Sheets and Slides', url: 'https://docs.google.com', free: 'Free', use: 'Write, calculate and present; saves by itself.', tip: 'Share with "Can comment" so friends can review without changing your work.' },
            { name: 'Google Forms', url: 'https://forms.google.com', free: 'Free', use: 'Surveys, quizzes and registrations.', tip: 'Turn on "Make this a quiz" to mark answers automatically.' },
            { name: 'Google Drive', url: 'https://drive.google.com', free: 'Free plan', use: '15 GB free for files, shared with phone and laptop.', tip: 'One folder per semester and subject: you will find anything in seconds.' },
            { name: 'Google Classroom', url: 'https://classroom.google.com', free: 'Free', use: 'Assignments and class materials from teachers.', tip: 'Turn on email notifications so you never miss a deadline.' },
            { name: 'Google Sites', url: 'https://sites.google.com', free: 'Free', use: 'Make a simple website with no code.', tip: 'Build a portfolio site for your projects in an hour.' },
            { name: 'Microsoft 365 on the web', url: 'https://www.office.com', free: 'Free plan', use: 'Word, Excel and PowerPoint free in the browser.', tip: 'Many colleges give students a free full Microsoft 365 account: ask yours.' },
            { name: 'OneDrive', url: 'https://onedrive.live.com', free: 'Free plan', use: 'Cloud storage that works with Word and Excel.', tip: 'Turn on folder backup so your laptop files are safe.' }
        ]
    },
    {
        id: 'everyday', title: 'Everyday apps', note: 'Documents, travel, money and files: small apps that save time every day.',
        tools: [
            { name: 'DigiLocker', url: 'https://www.digilocker.gov.in', free: 'Free', use: 'Your Aadhaar, marks cards, licence and more, as official digital copies.', tip: 'Documents from DigiLocker are accepted like originals in many places.' },
            { name: 'UMANG', url: 'https://web.umang.gov.in', free: 'Free', use: 'Hundreds of government services in one app: PF, gas, scholarships and more.', tip: 'Search the service by name instead of visiting many sites.' },
            { name: 'Aadhaar (UIDAI)', url: 'https://uidai.gov.in', free: 'Free', use: 'Download e-Aadhaar, update details, lock biometrics.', tip: 'Lock your Aadhaar biometrics when you are not using them.' },
            { name: 'Sanchar Saathi', url: 'https://sancharsaathi.gov.in', free: 'Free', use: 'See every SIM in your name and block a lost or stolen phone.', tip: 'Check once: report any number you did not take.' },
            { name: 'mParivahan / Parivahan', url: 'https://parivahan.gov.in', free: 'Free', use: 'Driving licence and vehicle papers, learner\'s licence test.', tip: 'Your digital licence in the app is valid with traffic police.' },
            { name: 'IRCTC', url: 'https://www.irctc.co.in', free: 'Free', use: 'Book train tickets.', tip: 'Save passenger details in your master list before Tatkal booking opens.' },
            { name: 'Google Maps', url: 'https://maps.google.com', free: 'Free', use: 'Directions, bus and metro routes, live traffic.', tip: 'Download an offline map of your city before you travel.' },
            { name: 'Splitwise', url: 'https://www.splitwise.com', free: 'Free plan', use: 'Splits shared costs: trips, rooms, food.', tip: 'Add a group for your room or trip and settle up once at the end.' },
            { name: 'iLovePDF', url: 'https://www.ilovepdf.com', free: 'Free plan', use: 'Merge, split, compress and convert PDFs.', tip: 'Compress a PDF to fit an upload size limit on application forms.' },
            { name: 'Squoosh', url: 'https://squoosh.app', free: 'Free', use: 'Make a photo smaller in KB, in the browser.', tip: 'Forms asking for a photo under 50 KB? Lower the quality slider until it fits.' },
            { name: 'Photopea', url: 'https://www.photopea.com', free: 'Free', use: 'A free photo editor like Photoshop, in the browser.', tip: 'Crop a passport photo to the exact size a form asks for.' },
            { name: 'Adobe Scan', url: 'https://www.adobe.com/acrobat/mobile/scanner-app.html', free: 'Free plan', use: 'Scans paper into clean PDFs and copies the text.', tip: 'Scan many pages into one PDF for an assignment or application.' },
            { name: 'Quick Share', url: 'https://www.android.com/better-together/quick-share-app/', free: 'Free', use: 'Send files between Android phones and Windows laptops, no cable.', tip: 'Faster than sending files to yourself on WhatsApp, and full quality.' },
            { name: 'WeTransfer', url: 'https://wetransfer.com', free: 'Free plan', use: 'Send big files with a link.', tip: 'Good for project videos too big for email.' },
            { name: 'Bitwarden', url: 'https://bitwarden.com', free: 'Free plan', use: 'A free password manager on every device.', tip: 'Remember one strong password; it remembers the rest.' }
        ]
    },
    {
        id: 'images', title: 'AI pictures', note: 'Make pictures from a sentence, for posters and projects.',
        tools: [
            { name: 'Bing Image Creator', url: 'https://www.bing.com/images/create', free: 'Free', use: 'Make pictures from text, free with a Microsoft account.', tip: 'Describe the subject, the style, the light and the colours.' },
            { name: 'Ideogram', url: 'https://ideogram.ai', free: 'Free plan', use: 'Good at pictures with readable text, like posters.', tip: 'Put the words you want on the poster in quotes.' },
            { name: 'Leonardo.Ai', url: 'https://leonardo.ai', free: 'Free plan', use: 'Pictures and art in many styles.', tip: 'Start from an image you like in its gallery and change the prompt.' },
            { name: 'Krea', url: 'https://www.krea.ai', free: 'Free plan', use: 'Make and improve pictures in real time.', tip: 'Use "Enhance" to make a small picture sharp and big.' }
        ]
    }
];

/** Keyboard shortcuts: [what it does, Windows, Mac]. */
export const SHORTCUT_GROUPS = [
    {
        id: 'everyday', title: 'Everyday (works almost everywhere)', keys: [
            ['Copy', 'Ctrl + C', '⌘ + C'],
            ['Paste', 'Ctrl + V', '⌘ + V'],
            ['Cut', 'Ctrl + X', '⌘ + X'],
            ['Undo', 'Ctrl + Z', '⌘ + Z'],
            ['Redo', 'Ctrl + Y', '⌘ + Shift + Z'],
            ['Select all', 'Ctrl + A', '⌘ + A'],
            ['Find on the page', 'Ctrl + F', '⌘ + F'],
            ['Save', 'Ctrl + S', '⌘ + S'],
            ['Print', 'Ctrl + P', '⌘ + P'],
            ['Paste without formatting', 'Ctrl + Shift + V', '⌘ + Shift + V']
        ]
    },
    {
        id: 'system', title: 'Windows and Mac', keys: [
            ['Screenshot of a part of the screen', 'Win + Shift + S', '⌘ + Shift + 4'],
            ['Switch between apps', 'Alt + Tab', '⌘ + Tab'],
            ['Search your computer', 'Win + S', '⌘ + Space'],
            ['Lock the screen', 'Win + L', 'Ctrl + ⌘ + Q'],
            ['Emoji picker', 'Win + .', 'Ctrl + ⌘ + Space'],
            ['Clipboard history', 'Win + V', '—'],
            ['Show the desktop', 'Win + D', 'Fn + F11'],
            ['Close a stuck app', 'Ctrl + Shift + Esc', '⌘ + Option + Esc'],
            ['Open File Explorer / a Finder window', 'Win + E', '⌘ + N (in Finder)'],
            ['Snap window to a side', 'Win + ← / →', '—'],
            ['Settings', 'Win + I', '⌘ + ,  (in most apps)'],
            ['Record the screen', 'Win + Alt + R (Xbox Game Bar)', '⌘ + Shift + 5'],
            ['Voice typing anywhere', 'Win + H', 'Press Fn twice (turn on Dictation)']
        ]
    },
    {
        id: 'browser', title: 'Browser (Chrome, Edge)', keys: [
            ['New tab', 'Ctrl + T', '⌘ + T'],
            ['Reopen the tab you just closed', 'Ctrl + Shift + T', '⌘ + Shift + T'],
            ['Close the tab', 'Ctrl + W', '⌘ + W'],
            ['Next tab', 'Ctrl + Tab', 'Ctrl + Tab'],
            ['Go to tab 1 to 8', 'Ctrl + 1…8', '⌘ + 1…8'],
            ['Type in the address bar', 'Ctrl + L', '⌘ + L'],
            ['Private (incognito) window', 'Ctrl + Shift + N', '⌘ + Shift + N'],
            ['Bookmark the page', 'Ctrl + D', '⌘ + D'],
            ['Zoom in / out / reset', 'Ctrl + + / − / 0', '⌘ + + / − / 0'],
            ['Reload, ignoring the cache', 'Ctrl + Shift + R', '⌘ + Shift + R'],
            ['History', 'Ctrl + H', '⌘ + Y'],
            ['Back / forward', 'Alt + ← / →', '⌘ + [ / ]'],
            ['Developer tools (for coders)', 'F12', '⌘ + Option + I']
        ]
    },
    {
        id: 'docs', title: 'Word and Google Docs', keys: [
            ['Bold / Italic / Underline', 'Ctrl + B / I / U', '⌘ + B / I / U'],
            ['Add a link', 'Ctrl + K', '⌘ + K'],
            ['Word count (Google Docs)', 'Ctrl + Shift + C', '⌘ + Shift + C'],
            ['Voice typing (Google Docs)', 'Ctrl + Shift + S', '⌘ + Shift + S'],
            ['Centre the text', 'Ctrl + E', '⌘ + E (Docs: ⌘ + Shift + E)'],
            ['Bigger / smaller text', 'Ctrl + Shift + > / <', '⌘ + Shift + > / <'],
            ['Start of / end of document', 'Ctrl + Home / End', '⌘ + ↑ / ↓']
        ]
    },
    {
        id: 'sheets', title: 'Excel and Google Sheets', keys: [
            ['Sum the cells above', 'Alt + =', '⌘ + Shift + T'],
            ['Jump to the last filled cell', 'Ctrl + Arrow', '⌘ + Arrow'],
            ['Select the whole column / row', 'Ctrl + Space / Shift + Space', 'Ctrl + Space / Shift + Space'],
            ['New line inside a cell', 'Alt + Enter', 'Option + Enter'],
            ['Copy the cell above into this one', 'Ctrl + D', '⌘ + D'],
            ["Today's date", 'Ctrl + ;', '⌘ + ;'],
            ['Edit the cell', 'F2', 'Fn + F2'],
            ['Format as a table (Excel)', 'Ctrl + T', '⌘ + T']
        ]
    },
    {
        id: 'code', title: 'VS Code (for coders)', keys: [
            ['Command palette: find any command', 'Ctrl + Shift + P', '⌘ + Shift + P'],
            ['Open a file by name', 'Ctrl + P', '⌘ + P'],
            ['Comment / uncomment the line', 'Ctrl + /', '⌘ + /'],
            ['Move the line up / down', 'Alt + ↑ / ↓', 'Option + ↑ / ↓'],
            ['Copy the line up / down', 'Shift + Alt + ↑ / ↓', 'Shift + Option + ↑ / ↓'],
            ['Select the next same word', 'Ctrl + D', '⌘ + D'],
            ['Tidy (format) the file', 'Shift + Alt + F', 'Shift + Option + F'],
            ['Open the terminal', 'Ctrl + `', 'Ctrl + `']
        ]
    },
    {
        id: 'slides', title: 'PowerPoint and Google Slides', keys: [
            ['New slide', 'Ctrl + M', '⌘ + M (PowerPoint: ⌘ + Shift + N)'],
            ['Start the slideshow from the beginning', 'F5', '⌘ + Shift + Enter (PowerPoint: ⌘ + Shift + Return)'],
            ['Start from the current slide', 'Shift + F5', '⌘ + Enter (Slides)'],
            ['Duplicate the selected item or slide', 'Ctrl + D', '⌘ + D'],
            ['Group the selected shapes', 'Ctrl + G', '⌘ + Option + G'],
            ['Black screen during a slideshow', 'B', 'B'],
            ['Go to slide number', 'Type the number + Enter', 'Type the number + Return']
        ]
    },
    {
        id: 'meet', title: 'Gmail, Google Meet and Zoom', keys: [
            ['Gmail: write a new email', 'C', 'C'],
            ['Gmail: reply / reply all / forward', 'R / A / F', 'R / A / F'],
            ['Gmail: send the email', 'Ctrl + Enter', '⌘ + Enter'],
            ['Meet: mute / unmute', 'Ctrl + D', '⌘ + D'],
            ['Meet: camera on / off', 'Ctrl + E', '⌘ + E'],
            ['Zoom: mute / unmute', 'Alt + A', '⌘ + Shift + A'],
            ['Zoom: camera on / off', 'Alt + V', '⌘ + Shift + V'],
            ['Zoom: hold to talk while muted', 'Space', 'Space']
        ]
    }
];

/** Short tips by topic. `try`: something to copy and use (an AI prompt or a search). */
const TIP_GROUPS_ALL = [
    {
        id: 'prompts', title: 'Using AI well', tips: [
            { title: 'Give it a role, the task and the format', body: 'Who it should be, what you want, and how the answer should look.', try: 'You are a patient physics teacher. Explain Ohm\'s law to a first-year student in 5 short points, with one everyday example.' },
            { title: 'Let it quiz you', body: 'Learning sticks when you answer, not when you read.', try: 'Ask me 5 questions on photosynthesis, one at a time. Wait for my answer, then tell me if I was right and why.' },
            { title: 'Ask for steps, not just the answer', body: 'For maths and coding, ask it to explain each step so you can do the next one alone.', try: 'Don\'t give me the final answer. Give me a hint for the first step of this problem: …' },
            { title: 'Check the facts', body: 'AI can sound sure and still be wrong. Check names, dates, numbers and quotes in a trusted source.' },
            { title: 'Keep private things private', body: 'Never paste passwords, OTPs, Aadhaar or bank details, or other people\'s personal information into an AI tool.' },
            { title: 'Paste your notes, ask for a summary', body: 'AI is best at working with what you give it. Paste a chapter and ask for the 10 key points.', try: 'Summarise these notes in 10 bullet points for revision, with one example each: …' },
            { title: 'Ask for a study plan', body: 'Give it your exam date, subjects and free hours each day.', try: 'Make a 14-day study plan for my exams. Subjects: DBMS, OS, Maths. I have 3 hours a day. Include revision days.' },
            { title: 'Use it to improve your work, not replace it', body: 'Write your answer first, then ask AI to find what is missing or unclear. Submitting AI work as your own can break your college\'s rules.', try: 'Here is my answer. Tell me 3 things that are missing or unclear, but don\'t rewrite it: …' }
        ]
    },
    {
        id: 'apptricks', title: 'Get more from your apps', tips: [
            { title: 'Tell ChatGPT about yourself once', body: 'In Settings → Personalization, add your course, year and how you like answers. Every chat then fits you.', try: 'I am a 2nd-year B.Com student in India. Explain simply, with Indian examples, in short points.' },
            { title: 'Practise speaking with voice mode', body: 'ChatGPT and Gemini have a voice mode: talk to them in English for interview or speaking practice.', try: 'Act as an interviewer for a fresher software job. Ask me one question at a time and give feedback after each answer.' },
            { title: 'Keep a subject together in a Project', body: 'ChatGPT and Claude have Projects: put a subject\'s notes and chats in one place so the AI remembers them.' },
            { title: 'NotebookLM study guides', body: 'Upload your notes, then ask for a study guide, an FAQ or a mind map made only from them.' },
            { title: 'Summarise a PDF in the browser', body: 'Open a PDF in Microsoft Edge and ask Copilot in the side panel to summarise it or answer questions from it.' },
            { title: 'Homework help with Google Lens', body: 'Point the camera at a question: Lens shows steps and videos. Try it yourself first, then check.' },
            { title: 'Make a quiz from your notes', body: 'Ask an AI to turn your notes into a Google Forms-ready quiz, then paste it into Forms.', try: 'Make 10 multiple-choice questions from these notes, with 4 options each and the answer marked: …' },
            { title: 'Better AI pictures', body: 'Name the subject, the style, the light, the colours and the shape.', try: 'A poster of a college tech fest, flat illustration, blue and orange, bold title "TECHNOVA 2026", A4 portrait' },
            { title: 'Use a temporary chat for private things', body: 'ChatGPT, Gemini and others offer a temporary or incognito chat that is not saved to your history.' },
            { title: 'Translate a whole document', body: 'Google Translate and DeepL translate whole Word or PDF files and keep the layout.' },
            { title: 'Captions and notes from any video', body: 'On YouTube, open "Show transcript" under the video; paste it into an AI to get notes.', try: 'Make clear revision notes with headings from this lecture transcript: …' },
            { title: 'Search inside your photos', body: 'In Google Photos or iPhone Photos, search "whiteboard", "receipt" or a word in the picture to find it fast.' }
        ]
    },
    {
        id: 'life', title: 'Everyday life hacks', tips: [
            { title: 'Photo and signature for online forms', body: 'Forms often want a photo of 20–50 KB and a set size. Crop in Photopea, then shrink in Squoosh until it fits.' },
            { title: 'Keep documents in DigiLocker', body: 'Marks cards, Aadhaar and licence in one safe place: no running home for a copy.' },
            { title: 'Emergency SOS', body: 'In India, dial 112 for any emergency. Set up Emergency SOS: on most Android phones press the power button 5 times; on iPhone hold the side and a volume button.' },
            { title: 'Share live location when travelling late', body: 'Google Maps or WhatsApp → Share live location with family until you reach.' },
            { title: 'Read any sign or menu', body: 'Google Translate → Camera: point at text in another language to read it in yours.' },
            { title: 'Reminders by voice', body: 'Say "Hey Google, remind me to pay the fees on Friday at 5 pm" (or ask Siri on iPhone).' },
            { title: 'A shared shopping list', body: 'A Google Keep checklist shared with family or roommates updates for everyone.' },
            { title: 'Never miss a renewal', body: 'Put recharge, fee and subscription dates in Google Calendar with a reminder 3 days before.' },
            { title: 'Clean your inbox', body: 'Search "unsubscribe" in Gmail and unsubscribe from what you never read.' },
            { title: 'Let AI write the polite message', body: 'Leave letters, requests and apologies in seconds; read and change it before sending.', try: 'Write a short, polite email to my class teacher asking for 2 days\' leave on 12 and 13 December for my sister\'s wedding.' },
            { title: 'Plan meals on a budget', body: 'Living in a hostel or PG? Ask AI for simple, cheap meals.', try: 'Give me a 7-day vegetarian meal plan under ₹100 a day using only a kettle and a small induction stove.' },
            { title: 'Plan a trip with AI', body: 'Give it your budget, days and interests, then check timings and prices yourself.', try: 'Plan a 2-day trip to Mysuru for 4 students from Bengaluru by train, budget ₹2,000 each, with places to visit and food to try.' },
            { title: 'Charge smarter', body: 'Keep the battery between 20% and 80% when you can, and turn on battery protection or optimised charging if your phone has it.' },
            { title: 'Free files between phone and laptop', body: 'Quick Share (Android–Windows), AirDrop (Apple), or Google Drive sends files without a cable and at full quality.' }
        ]
    },
    {
        id: 'whatsapp', title: 'WhatsApp tricks', tips: [
            { title: 'Message yourself', body: 'Search your own name or number in a new chat: a private place for notes, links and files.' },
            { title: 'Format your text', body: '*bold*, _italic_, ~strike~ and ```monospace```. Start a line with "- " for a list.', try: '*Meeting at 5 pm* in _Room 204_ — bring your ```project report```' },
            { title: 'Turn on two-step verification', body: 'Settings → Account → Two-step verification: a 6-digit PIN stops others taking over your WhatsApp.' },
            { title: 'Send photos in HD', body: 'Tap the HD button before you send, or send as a Document for full quality.' },
            { title: 'Lock private chats', body: 'Long-press a chat → Lock chat: it opens only with your fingerprint or face.' },
            { title: 'Stop auto-downloads', body: 'Settings → Storage and data: turn off auto-download on mobile data to save data and phone space.' },
            { title: 'Use WhatsApp on your laptop', body: 'web.whatsapp.com or the desktop app: type faster and send files from your computer.' },
            { title: 'Disappearing messages', body: 'For chats you do not need to keep: messages delete themselves after a set time.' }
        ]
    },
    {
        id: 'maps', title: 'Google Maps tricks', tips: [
            { title: 'Offline maps', body: 'Tap your profile picture → Offline maps → Select your own map. Directions work without internet.' },
            { title: 'Remember where you parked', body: 'Tap the blue dot → Save parking.' },
            { title: 'Bus, metro and train routes', body: 'Choose the train/bus icon for public transport with times and changes.' },
            { title: 'See when a place is crowded', body: 'Open a place and scroll to "Popular times" to visit when it is quiet.' },
            { title: 'Add stops to a trip', body: 'After choosing a destination, tap ⋮ → Add stop to plan several places in one route.' },
            { title: 'Measure a distance', body: 'On a computer, right-click on the map → Measure distance.' },
            { title: 'Save your places', body: 'Save home, college and favourite places in lists to get there in one tap.' }
        ]
    },
    {
        id: 'study', title: 'Study smarter', tips: [
            { title: 'Pomodoro: 25 minutes on, 5 off', body: 'Study 25 minutes with your phone away, rest 5. After four rounds, take a longer break.' },
            { title: 'Test yourself (active recall)', body: 'Close the book and write down everything you remember. The gaps show you what to revise.' },
            { title: 'Revise on a schedule (spaced repetition)', body: 'Revise a topic after 1 day, 3 days, a week and a month. Each review takes less time and lasts longer.' },
            { title: 'Explain it simply (Feynman technique)', body: 'Explain the topic as if to a 12-year-old. Where you get stuck is what you have not understood yet.' },
            { title: 'Mix topics when you practise', body: 'Solving different kinds of problems in one session prepares you better for exams than one kind at a time.' },
            { title: 'Sleep is part of studying', body: 'Your brain stores what you learnt while you sleep. A night before an exam without sleep costs more than it gains.' }
        ]
    },
    {
        id: 'productivity', title: 'Get more done', tips: [
            { title: 'The 2-minute rule', body: 'If something takes less than 2 minutes (a reply, filing a paper), do it now.' },
            { title: 'Plan tomorrow tonight', body: 'Write tomorrow\'s 3 most important tasks before you sleep. Start the day with the hardest one.' },
            { title: 'Turn on Focus / Do Not Disturb', body: 'Silence notifications while you study. Most phones let you allow calls from family only.' },
            { title: 'Block time in your calendar', body: 'Give each task a fixed time slot, like a class. A task with a time gets done.' },
            { title: 'One thing at a time', body: 'Switching between tasks wastes time. Finish one piece before you open the next tab.' },
            { title: 'Keep files tidy', body: 'One folder per subject, and names like "2026-12-07 DBMS notes". You will find anything in seconds.' }
        ]
    },
    {
        id: 'search', title: 'Search like a pro', tips: [
            { title: 'Exact words', body: 'Put words in quotes to find that exact phrase.', try: '"database normalization" examples' },
            { title: 'Search one website', body: 'Add site: and the website.', try: 'site:nptel.ac.in machine learning' },
            { title: 'Find PDFs and slides', body: 'Add filetype: with pdf or ppt.', try: 'operating systems notes filetype:pdf' },
            { title: 'Leave a word out', body: 'Put a minus before a word you do not want.', try: 'python course -paid' },
            { title: 'Search by picture', body: 'In Google, tap the camera icon (Google Lens) to search with a photo.' },
            { title: 'Find on a phone page', body: 'In Chrome on a phone, tap ⋮ → "Find in page" to search the page you are reading.' }
        ]
    },
    {
        id: 'career', title: 'Career and interviews', tips: [
            { title: 'Answer with STAR', body: 'Situation, Task, Action, Result: tell a short story with a clear result.' },
            { title: 'A one-page résumé', body: 'Skills and projects first, then education. Use numbers: "Made a website used by 200 students".' },
            { title: 'Research before the interview', body: 'Know what the company does, one recent piece of news about it, and why you want to work there.' },
            { title: 'Practise aloud', body: 'Saying answers aloud is different from thinking them. Use the mock interviews in Job Preparation.' },
            { title: 'Have questions to ask', body: 'At the end, ask something like "What would a good first month look like in this role?"' },
            { title: 'Turn your project into one strong line', body: 'What you built, with what, and the result.', try: 'Built a library management app in Python and MySQL used by 150 students in my college.' },
            { title: 'Follow up after an interview', body: 'A short thank-you email the same day keeps you in their mind.' },
            { title: 'A professional email address', body: 'Use firstname.lastname@… for job applications, not a nickname.' }
        ]
    },
    {
        id: 'safety', title: 'Stay safe online', tips: [
            { title: 'Never share an OTP', body: 'No bank, company or college ever asks for your OTP. Anyone who does is a scammer.' },
            { title: 'Turn on 2-step verification', body: 'For Gmail, Instagram and banking. A stolen password alone is then not enough to get in.' },
            { title: 'Check links before you tap', body: 'Look for spelling tricks like "g00gle" or "amaz0n" and unexpected messages saying you won something.' },
            { title: 'Use different passwords', body: 'A password manager (Google Password Manager is free and built into Chrome and Android) remembers them for you.' },
            { title: 'Fake job offers', body: 'A real job never asks you to pay a fee. Be careful with "work from home, earn ₹50,000 a week" messages.' },
            { title: 'Think before you post', body: 'Employers look at public profiles. Keep personal things private.' },
            { title: 'Lock your phone and laptop', body: 'A screen lock and "Find my device" (Android) or "Find My" (iPhone) protect your data if it is lost.' },
            { title: 'Public Wi-Fi', body: 'Avoid banking or entering passwords on free public Wi-Fi. Use mobile data for that.' },
            { title: 'Report cyber fraud fast', body: 'In India, call 1930 or report at cybercrime.gov.in. Reporting quickly can stop the money.' }
        ]
    },
    {
        id: 'exams', title: 'Exam time', tips: [
            { title: 'Start with past papers', body: 'Solve last 3–5 years\' papers first. You will see which topics come again and again.' },
            { title: 'Make a one-page summary per unit', body: 'Formulas, definitions and diagrams on one page. On the last day, revise only these pages.' },
            { title: 'Plan the paper in the first 5 minutes', body: 'Read the whole paper, mark the questions you know best, and answer those first.' },
            { title: 'Write to the marks', body: 'A 10-mark answer needs more points than a 2-mark one. Use headings, points and a diagram where it helps.' },
            { title: 'Practise with a timer', body: 'Do one full paper at home in the real time limit. You will learn your speed before the day.' },
            { title: 'Exam morning', body: 'Eat something light, carry two pens, your hall ticket and ID, and reach early.' },
            { title: 'Ask AI to test you, not to write for you', body: 'Use it to make practice questions from your syllabus.', try: 'Here is my syllabus for Unit 2: … Make 10 likely exam questions: 5 short (2 marks) and 5 long (10 marks).' }
        ]
    },
    {
        id: 'english', title: 'Speak and write better', tips: [
            { title: 'Learn 5 new words a day', body: 'Write each in a sentence about your own life. Use them that same day.' },
            { title: 'Shadow a speaker', body: 'Play a short English video, pause after each sentence and repeat it the same way. It improves fluency and accent.' },
            { title: 'Record yourself', body: 'Record a 1-minute talk on any topic, listen back, and note one thing to improve.' },
            { title: 'Write a clear email', body: 'A clear subject, a greeting, the point in the first line, a polite close and your full name.', try: 'Subject: Request for leave on 12 Dec — Priya, BCA 2nd year' },
            { title: 'Think in English', body: 'Describe what you are doing in English in your head: it makes speaking faster.' },
            { title: 'Ask AI to correct you', body: 'Write a paragraph, then ask it to point out your mistakes with the reason.', try: 'Correct the grammar in my paragraph and list each mistake with a short reason. Do not change my ideas: …' },
            { title: 'Present with confidence', body: 'Practise standing up, look at people (not the slides), and pause instead of saying "um".' }
        ]
    },
    {
        id: 'money', title: 'Money basics', tips: [
            { title: 'Track every rupee for a month', body: 'Note what you spend each day. Most people find one habit to cut in the first week.' },
            { title: 'The 50/30/20 idea', body: 'Needs 50%, wants 30%, savings 20%. Even saving 10% from pocket money builds the habit.' },
            { title: 'UPI safety', body: 'You enter your UPI PIN only to send money, never to receive it. A "collect request" asking for your PIN is a scam.' },
            { title: 'Use student discounts', body: 'Many apps give student prices or free plans: GitHub, Canva, Figma, Spotify, Apple Music and more. Look for "student" on their sites.' },
            { title: 'Scholarships every year', body: 'Check the National Scholarship Portal (scholarships.gov.in) and your state\'s portal. Also see Scholarships in Career Path here.' },
            { title: 'Start small with saving', body: 'A recurring deposit or SIP of even ₹500 a month teaches discipline. Understand a product before you put money in.' }
        ]
    },
    {
        id: 'health', title: 'Health and focus', tips: [
            { title: 'The 20-20-20 rule for your eyes', body: 'Every 20 minutes, look at something 20 feet away for 20 seconds.' },
            { title: 'Water and a short walk', body: 'Mild thirst lowers focus. Keep a bottle nearby and stand up every hour.' },
            { title: 'Sleep 7–8 hours', body: 'Same time to bed and up each day. Put the phone away 30 minutes before sleeping.' },
            { title: 'Move every day', body: '20 minutes of walking, sport or yoga improves mood and memory.' },
            { title: 'Breathe before an exam or interview', body: 'Breathe in for 4 seconds, hold 4, out 4, hold 4. Repeat 4 times to calm down.' },
            { title: 'It is okay to ask for help', body: 'Talk to a friend, family member or counsellor if you feel low. In India, Tele-MANAS is free and open 24×7: call 14416.' }
        ]
    },
    {
        id: 'phone', title: 'Phone tricks', tips: [
            { title: 'Scan documents with your phone', body: 'Google Drive (+ → Scan) or the iPhone Notes app make clean PDFs from paper. No scanner needed.' },
            { title: 'Copy text from any photo', body: 'Google Lens on Android, or press and hold text in a photo on iPhone, to copy it.' },
            { title: 'Circle to Search', body: 'On many new Android phones, hold the home button or bar and circle anything on the screen to search it.' },
            { title: 'Share Wi-Fi with a QR code', body: 'Wi-Fi settings → your network → Share shows a QR code friends can scan.' },
            { title: 'Free up space', body: 'Google Photos → "Free up space" deletes photos already backed up. Files by Google finds junk and duplicates.' },
            { title: 'Mute groups, not friends', body: 'Mute busy WhatsApp groups and turn off their media auto-download to save data and focus.' }
        ]
    },
    {
        id: 'college', title: 'College life', tips: [
            { title: 'Sit in the front two rows', body: 'You focus better, and teachers remember you when there is a project or recommendation to give.' },
            { title: 'Build things, not only marks', body: 'Two small projects you can show matter more in placements than one extra percent.' },
            { title: 'Join one club or team', body: 'Clubs, NSS, NCC, fests and hackathons build leadership and friends, and give you stories for interviews.' },
            { title: 'Talk to your seniors', body: 'Ask them which electives, internships and teachers helped them most.' },
            { title: 'Keep a "wins" file', body: 'Save certificates, photos and results in one folder as they happen. Résumé time becomes easy.' },
            { title: 'Start internships early', body: 'Even a short or unpaid one in your 2nd year teaches more than waiting for the final year.' }
        ]
    },
    {
        id: 'coding', title: 'Coding tips', tips: [
            { title: 'Read the error message', body: 'The last lines usually say what and where. Search the exact message in quotes.' },
            { title: 'Code a little, run often', body: 'Write a few lines, run, check. Small steps make bugs easy to find.' },
            { title: 'Use Git from day one', body: 'Commit after each working change with a clear message. You can always go back.' },
            { title: 'Explain it to a rubber duck', body: 'Explaining your code line by line, even to an object, often shows you the bug.' },
            { title: 'Ask AI to explain, then write it yourself', body: 'You learn more by typing the fix than by pasting it.', try: 'Explain what this error means and where to look, but don\'t give me the fixed code: …' },
            { title: 'Put projects on GitHub with a README', body: 'A screenshot, what it does and how to run it. Recruiters open the README first.' }
        ]
    }
];

/** Every tip, for the tip of the day. */
/** Only tips with something to copy are shown (2026-12-07, the user: "only copy msg cards you keep"); the rest stay here, unused. */
// "Search like a pro" taken out too (2026-12-07, the user: remove this).
const HIDDEN_GROUPS = new Set(['search']);
export const TIP_GROUPS = TIP_GROUPS_ALL.filter((g) => !HIDDEN_GROUPS.has(g.id)).map((g) => ({ ...g, tips: g.tips.filter((t) => t.try) })).filter((g) => g.tips.length);
export const ALL_TIPS = TIP_GROUPS.flatMap((g) => g.tips.map((t) => ({ ...t, group: g.title })));

/**
 * Ready AI prompts to copy (2026-12-07, "add more features here"): the words in [brackets] are filled in by the
 * student. Work in any AI assistant.
 */
export const PROMPT_GROUPS = [
    {
        id: 'study', title: 'Study', prompts: [
            { title: 'Explain it from the start', text: 'Explain [topic] to me as if I am new to it. Start with a simple example from daily life, then the proper definition, then one exam-style example.' },
            { title: 'Make flashcards', text: 'Make 15 flashcards from these notes, as "Question — Answer", short and clear: [paste notes]' },
            { title: 'Check my solution', text: 'Here is my solution to [problem]. Don\'t solve it for me. Tell me which step is wrong and give a hint to fix it: [paste solution]' },
            { title: 'Compare two ideas', text: 'Compare [idea A] and [idea B] in a table: meaning, how they work, an example of each, and when to use which.' },
            { title: 'A trick to remember', text: 'Give me an easy way (a story or short phrase) to remember [list or formula].' },
            { title: 'Teach me with questions', text: 'Teach me [topic] by asking me questions one at a time. Explain only when I get one wrong.' },
            { title: 'Revise the night before', text: 'I have an exam on [subject] tomorrow. From this syllabus, list the 10 most important topics with a 2-line summary of each: [paste syllabus]' }
        ]
    },
    {
        id: 'writing', title: 'Writing', prompts: [
            { title: 'Improve my writing', text: 'Improve the grammar and flow of this text. Keep my words and meaning where you can, and list what you changed: [paste text]' },
            { title: 'Make it shorter', text: 'Make this half as long without losing the main points: [paste text]' },
            { title: 'Plan an essay', text: 'Make an outline for a [500]-word essay on [topic]: an introduction, 3 main points with one example each, and a conclusion.' },
            { title: 'Make it formal', text: 'Rewrite this message in a polite, formal tone for my [teacher / manager]: [paste message]' },
            { title: 'Write a presentation', text: 'Make a [6]-slide outline for a [10]-minute talk on [topic]: a title and 3–4 short points for each slide, and what I should say.' }
        ]
    },
    {
        id: 'career', title: 'Career', prompts: [
            { title: 'Résumé points from what I did', text: 'Turn this into 3 strong résumé bullet points that start with action words and show results: [describe what you did]' },
            { title: 'Fit my résumé to a job', text: 'Here is a job description and my résumé. Which skills from the job are missing or weak in my résumé, and how could I show them honestly? Job: [paste] Résumé: [paste]' },
            { title: '"Tell me about yourself"', text: 'Help me write a 60-second answer to "Tell me about yourself" for a [job] interview. I am a [course and year] student; my skills: [skills]; my projects: [projects].' },
            { title: 'Mock HR interview', text: 'Act as an HR interviewer for a fresher [job] role. Ask me 8 common questions one at a time, and after each answer tell me what was good and what to improve.' },
            { title: 'LinkedIn About section', text: 'Write a short, friendly LinkedIn "About" section for me, in first person, under 120 words. Course: [ ]. Skills: [ ]. Goal: [ ].' },
            { title: 'Cover letter', text: 'Write a short cover letter (under 200 words) for [role] at [company], based on my résumé, that sounds natural and not copied: [paste résumé]' }
        ]
    },
    {
        id: 'coding', title: 'Coding', prompts: [
            { title: 'Explain this code', text: 'Explain this code line by line, in simple words, as if I am a beginner: [paste code]' },
            { title: 'Find the bug', text: 'This code should [what it should do] but instead [what happens]. Help me find the bug: explain the cause first, then show the fix. [paste code]' },
            { title: 'Test cases', text: 'Give me test cases for this function, including edge cases (empty, very large, wrong input): [paste code]' },
            { title: 'How fast is it?', text: 'What is the time and space complexity of this code, and can it be made faster? Explain simply: [paste code]' },
            { title: 'Project ideas', text: 'Give me 5 beginner project ideas using [language / tool] that would look good on a résumé for a [job] role, with the main features of each.' }
        ]
    },
    {
        id: 'everyday', title: 'Everyday', prompts: [
            { title: 'Help me decide', text: 'I need to choose between [option A] and [option B]. Ask me 3 questions about what matters to me, then give pros and cons and your suggestion.' },
            { title: 'Plan my week', text: 'Here are my classes, tasks and deadlines this week: [list]. Make a simple day-by-day plan with breaks, and put the hardest work in the mornings.' },
            { title: 'Learn a skill in 30 days', text: 'Make a 30-day plan to learn [skill] for 1 hour a day, with free resources and a small project at the end.' },
            { title: 'Monthly budget', text: 'I get [₹ amount] a month. My fixed costs are [list]. Make a simple monthly budget that saves at least 10%.' },
            { title: 'Explain a form or letter', text: 'Explain in simple words what this letter or form is asking me to do, and what I should do next: [paste text]' }
        ]
    }
];

/**
 * Did-you-know facts by topic (2026-12-07, the user: "add another feature, give different facts"; then "add more facts,
 * more topics"). Well-established facts only; numbers that change over time are worded as "about" or "more than".
 */
export const FACT_GROUPS = [
    {
        id: 'basics', title: 'Basics', emoji: '📘', facts: [
            'There are 7 continents and 5 oceans on Earth.',
            'Asia is the largest continent, and the Pacific is the largest ocean.',
            'Earth is the third planet from the Sun. Jupiter is the largest planet and Mercury the smallest.',
            'The Sun is a star: the closest one to us.',
            'Earth takes 24 hours to spin once (a day) and about 365¼ days to go round the Sun (a year).',
            'A normal year has 365 days; a leap year, every 4 years, has 366, with 29 February.',
            'The Moon takes about 27 days to go round the Earth.',
            'Mount Everest, 8,849 metres, is the highest mountain on Earth.',
            'The Nile is usually listed as the longest river in the world.',
            'Water boils at 100 °C and freezes at 0 °C (at sea level).',
            'Light travels faster than sound: that is why you see lightning before you hear thunder.',
            'The three primary colours of light are red, green and blue.',
            'Plants need sunlight, water and air to make their food.',
            'Your body gets vitamin D when your skin is in sunlight.',
            'An adult has about 5 litres of blood, pumped round the body by the heart.',
            'We have five main senses: sight, hearing, smell, taste and touch.',
            '1 kilometre = 1,000 metres, 1 kilogram = 1,000 grams and 1 litre = 1,000 millilitres.',
            'New Delhi is the capital of India.',
            'India has 28 states and 8 union territories.',
            'India became independent on 15 August 1947 and a republic on 26 January 1950.',
            'India\'s national animal is the tiger, its national bird the peacock, its national flower the lotus and its national fruit the mango.',
            '"Jana Gana Mana" is India\'s national anthem and "Vande Mataram" its national song.',
            'The Indian flag is saffron, white and green, with a navy-blue Ashoka Chakra of 24 spokes in the middle.',
            'Jawaharlal Nehru was India\'s first Prime Minister and Dr Rajendra Prasad its first President.',
            'Mahatma Gandhi is called the Father of the Nation.',
            'Teachers\' Day (5 September) is Dr S. Radhakrishnan\'s birthday; Children\'s Day (14 November) is Jawaharlal Nehru\'s.',
            'India\'s currency is the Indian rupee (₹).'
        ]
    },
    {
        id: 'space', title: 'Space', emoji: '🚀', facts: [
            'Sunlight takes about 8 minutes and 20 seconds to reach Earth, so you always see the Sun as it was 8 minutes ago.',
            'A day on Venus (243 Earth days to spin once) is longer than its year (225 Earth days to go round the Sun).',
            'Jupiter is so big that all the other planets of the solar system could fit inside it.',
            'The footprints on the Moon can last millions of years: there is no wind or rain there to wipe them away.',
            'With Chandrayaan-3 in August 2023, India became the first country to land near the Moon\'s south pole.',
            'India\'s Mangalyaan reached Mars orbit on its very first try in 2014, the first Asian country to do so.',
            'Aditya-L1, launched in 2023, is India\'s first mission to study the Sun.',
            'A spoonful of a neutron star would weigh around a billion tonnes on Earth.',
            'Olympus Mons on Mars is the tallest volcano known, about two and a half times as high as Mount Everest.',
            'Saturn is so light for its size that it would float in a big enough bathtub of water.',
            'The International Space Station goes round the Earth about every 90 minutes, so astronauts see around 16 sunrises a day.',
            'The Moon moves about 3.8 cm farther from Earth every year.',
            'The Sun holds about 99.8% of all the mass in our solar system.',
            'A year on Mercury lasts only 88 Earth days.',
            'Mars looks red because its soil is full of iron oxide, the same thing as rust.',
            'Neptune has the fastest winds in the solar system, over 2,000 km/h.',
            'Rakesh Sharma became the first Indian in space in 1984. Asked how India looked from space, he said "Saare jahan se achha".',
            'Halley\'s Comet comes back about every 76 years; its next visit is in 2061.',
            'Only 12 people have ever walked on the Moon, all between 1969 and 1972.',
            'In space, tears do not fall: they stay stuck to the eye as a little ball of water.',
            'Scientists estimate there are more stars in the universe than grains of sand on all of Earth\'s beaches.'
        ]
    },
    {
        id: 'body', title: 'Human body', emoji: '🫀', facts: [
            'An adult has 206 bones, but a baby is born with about 300; many join together as we grow.',
            'Your brain is about 2% of your body weight but uses about 20% of your energy.',
            'Your heart beats about 1 lakh (100,000) times a day.',
            'No two people have the same fingerprints, not even identical twins.',
            'The lining of your stomach renews itself every few days so the acid does not digest it.',
            'While you sleep, your brain clears out waste and stores what you learnt that day.',
            'The smallest bone in your body, the stapes, is in your ear and is about the size of a grain of rice.',
            'You are slightly taller in the morning than at night: the discs in your spine get squeezed during the day.',
            'Your skin is your largest organ.',
            'Your small intestine is about 6 metres long, folded up inside you.',
            'You blink about 15 to 20 times a minute, and less when you stare at a screen, which is why eyes feel dry.',
            'Your body has about 600 muscles.',
            'Your hair grows about 1 cm a month.',
            'Fingernails grow faster than toenails.',
            'Your body sheds about 30,000 to 40,000 skin cells every minute.',
            'Your left lung is a little smaller than your right, to make room for your heart.',
            'Yawning is catching: even reading about yawning can make you yawn.',
            'Laid end to end, all your blood vessels would stretch about 1 lakh km, more than twice round the Earth.',
            'Humans have the same number of neck bones as a giraffe: seven.',
            'Your stomach acid is strong enough to dissolve some metals.'
        ]
    },
    {
        id: 'science', title: 'Science', emoji: '🔬', facts: [
            'Water expands when it freezes. That is why ice floats and pipes can burst in winter.',
            'Honey does not spoil: honey found in ancient Egyptian tombs was still edible.',
            'Sound travels about 4 times faster in water than in air.',
            'A lightning bolt is about five times hotter than the surface of the Sun.',
            'Diamond and the "lead" in your pencil (graphite) are both made only of carbon.',
            'Bananas are very slightly radioactive because they contain potassium.',
            'The centre of the Earth is about as hot as the surface of the Sun.',
            'Pure water is a poor conductor of electricity; it is the salts and minerals in ordinary water that carry the current.',
            'Helium makes your voice sound high because sound travels faster through it than through air.',
            'Light travels about 3 lakh kilometres every second: it could go round the Earth over 7 times in one second.',
            'Glass is not a slow liquid: old windows are thicker at the bottom because of how they were made.',
            'A teaspoon of soil can hold more living microbes than there are people on Earth.',
            'Sound cannot travel through space, because there is no air to carry it.',
            'Hot air rises because it is lighter than cold air; that is how hot-air balloons fly.',
            'Bubbles are round because a sphere holds the most air with the least surface.',
            'Water is the only common substance found naturally on Earth as a solid, a liquid and a gas.',
            'An egg sinks in fresh water but floats in very salty water.',
            'Without air, a hammer and a feather fall at the same speed: an astronaut showed this on the Moon in 1971.',
            'Gold is so soft that one gram can be beaten into a sheet about a square metre in size.',
            'Rust is iron slowly reacting with oxygen and water.'
        ]
    },
    {
        id: 'nature', title: 'Animals', emoji: '🐙', facts: [
            'An octopus has three hearts and blue blood.',
            'India is home to about three-quarters of the world\'s wild tigers.',
            'Sea otters hold hands while they sleep so they do not drift apart.',
            'Hummingbirds are the only birds that can fly backwards.',
            'A group of flamingos is called a "flamboyance".',
            'Elephants are the only mammals that cannot jump.',
            'Owls cannot move their eyes, so they turn their heads instead, up to about 270 degrees.',
            'Crows can recognise human faces and remember people who were unkind to them.',
            'Dolphins sleep with one half of their brain at a time, so they can keep breathing.',
            'An ant can carry many times its own body weight.',
            'Japan\'s bullet train nose was redesigned after the kingfisher\'s beak to make it quieter and faster.',
            'Only male peafowl, the peacocks, have the long colourful tail. The peacock is India\'s national bird.',
            'A cheetah can go from 0 to about 100 km/h in around three seconds.',
            'A cow\'s stomach has four parts.',
            'No two zebras have exactly the same stripes.',
            'Bats are the only mammals that can truly fly.',
            'An elephant\'s trunk has tens of thousands of muscles.',
            'The king cobra, found in India, is the longest venomous snake in the world.',
            'Some parrots can live for more than 50 years.',
            'A giraffe\'s tongue can be about 50 cm long.',
            'Some turtles can take in oxygen through their bottoms while they rest underwater.'
        ]
    },
    {
        id: 'plants', title: 'Plants', emoji: '🌻', facts: [
            'Bamboo is a grass, and some kinds can grow almost a metre in a single day.',
            'Young sunflowers turn to follow the Sun across the sky; grown ones mostly face east.',
            'The Great Banyan Tree in Howrah, near Kolkata, spreads over about 4.5 acres and looks like a small forest.',
            'Some bristlecone pine trees in the USA are more than 4,000 years old.',
            'A Venus flytrap shuts only when an insect touches its hairs twice, so raindrops do not fool it.',
            'The lotus is India\'s national flower, and the banyan is its national tree.',
            'Phytoplankton, tiny plant-like life in the oceans, make about half of the oxygen on Earth.',
            'Rice is the main food for more than half of the world\'s people.',
            'The Rafflesia has the largest single flower, about 1 metre wide, and it smells like rotting meat.',
            'A 2,000-year-old date palm seed, found in Israel, was planted and grew into a tree.',
            'Neem twigs have been used in India to clean teeth for centuries.',
            'Plants make their own food from sunlight, water and carbon dioxide: this is photosynthesis.',
            'A large tree can draw up hundreds of litres of water on a hot day.',
            'A coconut is not a true nut: like a mango, it is a fruit with one hard seed (a drupe).'
        ]
    },
    {
        id: 'geography', title: 'Geography', emoji: '🌍', facts: [
            'Russia is the largest country by area and spreads across 11 time zones.',
            'Canada has the longest coastline of any country.',
            'Africa is the only continent that lies in all four hemispheres: north, south, east and west.',
            'Antarctica is the largest desert on Earth: a desert is a place with very little rain or snow, not only sand.',
            'The shore of the Dead Sea is the lowest land on Earth, about 430 metres below sea level.',
            'Mount Everest rises by a few millimetres every year as India\'s plate keeps pushing into Asia.',
            'Kangchenjunga, on the border of Sikkim and Nepal, is the third-highest mountain in the world.',
            'The Amazon carries more water than any other river in the world.',
            'The Sahara Desert is almost as big as the whole of the United States.',
            'Rajasthan is India\'s largest state by area, and Goa the smallest.',
            'The Ganga is the longest river in India.',
            'India shares land borders with seven countries.',
            'Vatican City is the smallest country in the world.',
            'Australia is both a country and a continent.',
            'Lake Baikal in Russia is the deepest lake on Earth and holds about a fifth of the world\'s unfrozen fresh water.',
            'The Siachen Glacier is one of the highest battlefields in the world.',
            'Majuli in Assam is one of the largest river islands in the world.'
        ]
    },
    {
        id: 'ocean', title: 'Oceans', emoji: '🌊', facts: [
            'Oceans cover about 71% of the Earth\'s surface.',
            'The Pacific Ocean is bigger than all the land on Earth put together.',
            'The Mariana Trench is about 11 km deep: Mount Everest could sit inside it with over 2 km of water above its top.',
            'Most of the deep ocean floor has never been seen by human eyes.',
            'The blue whale is the largest animal known to have ever lived, bigger than any dinosaur.',
            'The sea is salty mainly because rivers carry tiny amounts of salt and minerals from rocks into it, over millions of years.',
            'The Sundarbans, shared by India and Bangladesh, is the largest mangrove forest in the world.',
            'The Indian Ocean is the only ocean named after a country.',
            'Coral reefs cover less than 1% of the ocean floor but are home to about a quarter of all sea life.',
            'Every year, lakhs of olive ridley sea turtles come to nest together on Odisha\'s beaches.',
            'Tides are caused mainly by the pull of the Moon.',
            'Most of Earth\'s volcanoes are under the sea.',
            'Below about 1,000 metres, the sea is completely dark.',
            'Lakshadweep\'s islands are made of coral.'
        ]
    },
    {
        id: 'weather', title: 'Weather and climate', emoji: '⛈️', facts: [
            'Lightning strikes the Earth about 40 to 50 times every second.',
            'The monsoon brings about three-quarters of India\'s yearly rainfall.',
            'Snowflakes almost always have six sides, because of the way water molecules join when they freeze.',
            'A rainbow is really a full circle; from the ground we see only the top half.',
            'A big fluffy cloud can weigh hundreds of tonnes; its water is spread out in tiny drops.',
            'Thunder is the sound of air heated by lightning expanding very fast. Count the seconds after a flash and divide by 3 for the distance in km.',
            'The sky is blue because air scatters the blue part of sunlight more than the red.',
            'Sunsets look red and orange because the light passes through more air, which scatters the blue away.',
            'Clouds are white because their tiny drops scatter all colours of light; thick clouds look grey because less light gets through.',
            'Hail can fall even on hot summer days: it forms high up in tall storm clouds where it is freezing.',
            'The India Meteorological Department was set up in 1875.',
            'Cyclones in the north Indian Ocean get names from a list made by the countries of the region, India included.'
        ]
    },
    {
        id: 'environment', title: 'Environment', emoji: '🌱', facts: [
            'About a third of all food produced in the world is lost or wasted.',
            'A plastic bottle can take hundreds of years to break down.',
            'About three out of four of the world\'s main food crops need pollinators like bees to grow well.',
            'LED bulbs use at least 75% less energy than old filament bulbs and last many times longer.',
            'India started Project Tiger in 1973; tiger numbers have more than doubled since 2006.',
            'The Amazon rainforest is home to about one in ten of all known species of plants and animals.',
            'Switching off devices at the plug saves power: many use some electricity even on standby.',
            'About 97% of Earth\'s water is salty sea water; only a small part of the rest is fresh water we can easily use.',
            'A dripping tap can waste thousands of litres of water in a year.',
            'Glass can be recycled again and again without losing quality.',
            'Mangrove forests protect coasts from storms, waves and floods.',
            'Earthworms make soil richer by breaking down dead leaves and mixing the soil.',
            'World Environment Day is on 5 June.'
        ]
    },
    {
        id: 'food', title: 'Food', emoji: '🍛', facts: [
            'Peanuts are not nuts: they are legumes, like beans and peas.',
            'Bananas are berries, but strawberries are not.',
            'India is the world\'s largest producer of milk.',
            'Chillies, potatoes and tomatoes came to India from the Americas, only about 500 years ago.',
            'India is the world\'s largest producer of spices.',
            'Milk cools a mouth burning from chilli better than water, because the "heat" (capsaicin) mixes with fat, not water.',
            'A honeybee makes only about one-twelfth of a teaspoon of honey in its whole life.',
            'India is the world\'s largest producer of pulses (dal).',
            'Mango is India\'s national fruit, and India grows more mangoes than any other country.',
            'India is the second-largest producer of tea in the world, after China.',
            'Carrots used to be purple or yellow; orange carrots became common later.',
            'Apples float in water because about a quarter of an apple is air.',
            'Popcorn pops because the water inside each kernel turns to steam and bursts it open.',
            'A cashew nut grows hanging below a fruit called the cashew apple.'
        ]
    },
    {
        id: 'tech', title: 'Tech and AI', emoji: '🤖', facts: [
            'The words "artificial intelligence" were first used by John McCarthy in 1955–56, for a research meeting at Dartmouth.',
            'The first computer "bug" was a real moth, found stuck in a Harvard computer in 1947.',
            'The first website went online in 1991, made by Tim Berners-Lee at CERN. It is still online.',
            'Ray Tomlinson sent the first email between computers in 1971 and chose the @ sign for addresses.',
            'Your phone has far more computing power than the computers that guided Apollo 11 to the Moon in 1969.',
            'ChatGPT reached about 100 million users in around two months, one of the fastest-growing apps ever.',
            'India\'s UPI handles more than 10 billion payments every month.',
            '"Wi-Fi" is not short for anything: it is just a brand name.',
            'The QWERTY keyboard layout comes from typewriters of the 1870s.',
            'The Python programming language is named after the comedy group Monty Python, not the snake.',
            'Bluetooth is named after Harald "Bluetooth", a Danish king who united tribes, just as Bluetooth unites devices.',
            'The first YouTube video, "Me at the zoo", was uploaded in 2005 and is 19 seconds long.',
            'In 1980, a 2.5 GB hard drive was the size of a fridge and weighed about 250 kg.',
            'Until Android 10, Android versions were named after sweets: Cupcake, KitKat, Oreo, Pie…',
            'India\'s first satellite, Aryabhata, was launched in 1975.',
            'The first computer mouse, made in the 1960s by Douglas Engelbart, was a wooden box.',
            'The "Save" icon is a floppy disk, which most students today have never used.',
            'Google was first called "BackRub".',
            'The first text message ever sent, in 1992, said "Merry Christmas".',
            'CAPTCHA stands for "Completely Automated Public Turing test to tell Computers and Humans Apart".',
            'Junk email is called "spam" after a comedy sketch about a tinned meat called Spam.',
            'More than half of all web traffic now comes from mobile phones.'
        ]
    },
    {
        id: 'inventions', title: 'Inventions', emoji: '💡', facts: [
            'Penicillin, the first antibiotic, was discovered by accident by Alexander Fleming in 1928, from mould on a dish.',
            'The microwave oven was invented after a radar engineer noticed a chocolate bar melting in his pocket.',
            'Velcro was inspired by burrs (seed heads) that stuck to a dog\'s fur.',
            'The first mobile phone call was made in 1973 by Martin Cooper of Motorola.',
            'Sticky notes came from a glue that was "too weak", which turned out to be perfect for re-sticking paper.',
            'Narinder Singh Kapany, born in Punjab, is called the father of fibre optics, which carries the internet.',
            'Ajay Bhatt, born in India, was one of the inventors of the USB connector.',
            'The printing press with movable metal type was built by Johannes Gutenberg around 1440.',
            'X-rays were discovered by accident by Wilhelm Röntgen in 1895.',
            'The stethoscope was invented in 1816 by René Laennec, who felt awkward putting his ear on a patient\'s chest.',
            'The Wright brothers\' first powered flight, in 1903, lasted just 12 seconds.',
            'An ivory measuring scale found at Lothal in Gujarat is more than 4,000 years old.',
            'The ballpoint pen was patented by László Bíró in 1938.',
            'Alexander Graham Bell was granted the patent for the telephone in 1876.',
            'The non-stick coating Teflon was discovered by accident in 1938.'
        ]
    },
    {
        id: 'scientists', title: 'Indian scientists', emoji: '🔭', facts: [
            'C. V. Raman won the Nobel Prize in Physics in 1930 for the Raman effect. India celebrates National Science Day on 28 February for his discovery.',
            'Jagadish Chandra Bose showed that plants respond to the world around them, and did early work on radio waves.',
            'Srinivasa Ramanujan, mostly self-taught, left about 3,900 mathematical results; many are still studied today.',
            'Satyendra Nath Bose\'s work is why one family of particles is called "bosons", after him.',
            'Vikram Sarabhai is called the father of India\'s space programme; ISRO was set up in 1969.',
            'Homi J. Bhabha is called the father of India\'s nuclear programme.',
            'A. P. J. Abdul Kalam, the "Missile Man of India", became India\'s 11th President.',
            'Aryabhata wrote about 1,500 years ago that the Earth turns on its own axis.',
            'Sushruta, an ancient Indian surgeon, described operations including rebuilding the nose, an early form of plastic surgery.',
            'Kalpana Chawla was the first woman of Indian origin to go to space, in 1997.',
            'Anna Mani built weather instruments that helped India measure its own weather.',
            'Janaki Ammal, a botanist, helped breed sweeter varieties of sugarcane for India.',
            'M. S. Swaminathan led India\'s Green Revolution, which made the country self-sufficient in wheat and rice.',
            'Subrahmanyan Chandrasekhar won the 1983 Nobel Prize in Physics for his work on stars; NASA\'s Chandra X-ray telescope is named after him.',
            'Har Gobind Khorana shared the 1968 Nobel Prize in Medicine for work on the genetic code.',
            'Meghnad Saha\'s equation helps scientists work out how hot stars are.',
            'Venkatraman Ramakrishnan shared the 2009 Nobel Prize in Chemistry for studying ribosomes, the protein factories of cells.'
        ]
    },
    {
        id: 'india', title: 'India', emoji: '🇮🇳', facts: [
            'Zero as a number with its own rules was developed in India; Brahmagupta wrote those rules in 628 CE.',
            'Chess began in India as "chaturanga" about 1,500 years ago.',
            'Madhava of Sangamagrama, in Kerala, found a way to calculate π with an endless series in the 14th century, long before Europe.',
            'Nalanda in Bihar was a great university more than 1,500 years ago, with students from across Asia.',
            'The Constitution of India lists 22 official languages.',
            'India\'s Constitution is the longest written constitution of any country, and the original was written by hand.',
            'India has the largest postal network in the world, with about 1.5 lakh post offices.',
            'Mawsynram in Meghalaya is one of the wettest places on Earth.',
            'India\'s first passenger train ran in 1853, from Bombay (Mumbai) to Thane.',
            'The Chenab Rail Bridge in Jammu and Kashmir is the highest railway bridge in the world.',
            'The Statue of Unity in Gujarat, 182 metres tall, is the tallest statue in the world.',
            'Rabindranath Tagore wrote the national anthems of both India and Bangladesh.',
            'The national flag\'s design is credited to Pingali Venkayya.',
            'Lonar Lake in Maharashtra was made by a meteorite crashing into the Earth.',
            'India became the world\'s most populous country in 2023.',
            'Indian Railways carries more than 2 crore passengers every day.',
            'The Kumbh Mela is one of the largest gatherings of people on Earth.',
            'Chandigarh was planned by the architect Le Corbusier.',
            'Hampi in Karnataka, the old capital of the Vijayanagara Empire, is a UNESCO World Heritage Site.',
            'Bengaluru is often called the "Silicon Valley of India".',
            'India\'s national calendar is the Saka calendar.'
        ]
    },
    {
        id: 'sports', title: 'Sports', emoji: '🏏', facts: [
            'India has won 8 Olympic gold medals in hockey, more than any other country.',
            'Neeraj Chopra won India\'s first Olympic gold in athletics, in javelin, at the Tokyo Olympics.',
            'In December 2024, D. Gukesh, aged 18, became the youngest undisputed world chess champion ever.',
            'Snooker was invented in 1875 by British army officers in Jabalpur, India.',
            'Modern badminton grew from a game British officers played in Pune, then called "Poona".',
            'Kabaddi has its roots in ancient India.',
            'Olympic "gold" medals are mostly silver, covered with a layer of gold.',
            'A marathon is 42.195 km long.',
            'India won the Cricket World Cup in 1983 and 2011, and the T20 World Cup in 2007 and 2024.',
            'Sachin Tendulkar was the first man to score a double century in a one-day international, in 2010.',
            'India\'s National Sports Day, 29 August, is the birthday of hockey legend Major Dhyan Chand.',
            'Viswanathan Anand became India\'s first chess grandmaster in 1988.',
            'P. V. Sindhu was the first Indian woman to win two individual Olympic medals.',
            'Mary Kom is a six-time world boxing champion.',
            'A cricket pitch is 22 yards, about 20 metres, long.',
            'Football is the most watched sport in the world.'
        ]
    },
    {
        id: 'money', title: 'Money', emoji: '💰', facts: [
            'The Reserve Bank of India was set up in 1935.',
            'The ₹ symbol was adopted in 2010; it was designed by D. Udaya Kumar.',
            'The ₹1 note is issued by the Government of India, not the RBI, and is signed by the Finance Secretary.',
            'Indian banknotes show their value in 17 languages.',
            'Paper money was first used in China about a thousand years ago.',
            'The "Rule of 72": divide 72 by the yearly interest rate to find roughly how many years money takes to double. At 8%, about 9 years.',
            'Starting to save early matters more than saving a lot later, because interest also earns interest (compounding).',
            'UPI was launched in 2016 by the National Payments Corporation of India (NPCI).',
            'GST, the Goods and Services Tax, began in India in 2017.',
            'Inflation means prices rise over time, so ₹100 buys a little less each year.',
            'India\'s coins are made at four government mints: Mumbai, Hyderabad, Kolkata and Noida.',
            'A credit score in India usually ranges from 300 to 900; paying bills on time raises it.',
            'A common money rule is to keep an emergency fund of 3 to 6 months of expenses.'
        ]
    },
    {
        id: 'maths', title: 'Maths and numbers', emoji: '🔢', facts: [
            '111,111,111 × 111,111,111 = 12,345,678,987,654,321.',
            '1729 is the "Ramanujan number": the smallest number that is the sum of two cubes in two different ways (1³ + 12³ and 9³ + 10³).',
            'Take any 4-digit number (not all digits the same), arrange its digits largest-first and smallest-first and subtract. Repeat, and you reach 6174, Kaprekar\'s constant, within 7 steps.',
            'In a room of just 23 people, there is a better than 50% chance that two share a birthday.',
            'A googol is 1 followed by 100 zeros. Google\'s name comes from it.',
            'There is no zero in Roman numerals.',
            '0.999… (with the 9s going on forever) is exactly equal to 1.',
            '2520 is the smallest number that can be divided exactly by every number from 1 to 10.',
            'The "=" sign was invented in 1557 by Robert Recorde, to avoid writing "is equal to" again and again.',
            'In English spelling, every odd number has the letter "e" in it.',
            'A circle encloses the most area for a given length of boundary.',
            'In the 9 times table, the digits of each answer add up to 9 (up to 9 × 10): 9 × 7 = 63, and 6 + 3 = 9.',
            '0! (zero factorial) equals 1.',
            'The sequence 1, 1, 2, 3, 5, 8… was described by Indian scholars like Virahanka and Hemachandra long before Fibonacci.',
            'India celebrates National Mathematics Day on 22 December, Ramanujan\'s birthday.',
            'Pi Day is 14 March, because the date is written 3/14 in the US.',
            'A "baker\'s dozen" is 13.'
        ]
    },
    {
        id: 'words', title: 'Words and language', emoji: '🔤', facts: [
            'The dot over a small "i" or "j" is called a "tittle".',
            'English took "jungle", "bungalow", "pyjama", "thug" and "shampoo" from Indian languages.',
            '"Karma", "guru", "avatar" and "yoga" came into English from Sanskrit.',
            '"Typewriter" is one of the longest English words you can type using only the top row of letters.',
            '"The quick brown fox jumps over the lazy dog" uses every letter of the English alphabet.',
            'The word "alphabet" comes from the first two Greek letters, alpha and beta.',
            'Mandarin Chinese has the most native speakers; English has the most speakers when you count people who learnt it.',
            'The most common letter in English writing is "e".',
            'The word "set" has one of the longest entries in the Oxford English Dictionary, with hundreds of meanings.',
            '"Loot" came into English from the Hindi "lūṭ".',
            '"Bandana" comes from the Hindi "bāndhnā", to tie.',
            '"Rhythm" is one of the longest common English words with none of the vowels a, e, i, o, u.',
            'A palindrome reads the same backwards: "madam", "level", and the language name "Malayalam".',
            'Shakespeare is the first known writer to use hundreds of words still common today, like "eyeball" and "bedroom".',
            '"Pneumonoultramicroscopicsilicovolcanoconiosis", a lung disease, is one of the longest words in English dictionaries.'
        ]
    },
    {
        id: 'history', title: 'History', emoji: '🏛️', facts: [
            'Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid of Giza.',
            'The University of Oxford is older than the Aztec Empire.',
            'The Great Wall of China cannot be seen from space with the naked eye: that is a myth.',
            'The Indus Valley cities, like Mohenjo-daro, had covered drains and planned streets about 4,500 years ago.',
            'India\'s national emblem comes from the Lion Capital of Ashoka at Sarnath, made over 2,200 years ago.',
            'The Taj Mahal took about 20 years to build, with thousands of workers.',
            'The first recorded Olympic Games were held in Greece in 776 BCE.',
            'India became a republic on 26 January 1950, when the Constitution came into force.',
            'Gandhi\'s Salt March to Dandi in 1930 covered about 390 km in 24 days.',
            'The Iron Pillar in Delhi is more than 1,600 years old and has hardly rusted.',
            'Roman coins have been found in Tamil Nadu and Kerala, signs of trade with Rome about 2,000 years ago.',
            'The Chola navy sailed to Southeast Asia about 1,000 years ago.',
            'India held its first general election in 1951–52.',
            'The Rosetta Stone helped experts finally read ancient Egyptian hieroglyphs.'
        ]
    },
    {
        id: 'mind', title: 'Mind and habits', emoji: '🙂', facts: [
            'A new habit takes on average about two months to become automatic, though it varies a lot from person to person.',
            'Unfinished tasks stay on your mind more than finished ones, so just starting a task for 5 minutes makes it easier to continue.',
            'Screen light late at night can delay the sleep hormone melatonin, making it harder to fall asleep.',
            'Exercise releases chemicals in the brain that lift your mood and lower stress.',
            'In an emergency, a crowd often waits for someone else to act. Point at one person and say "You, please call 112."',
            'Writing down three good things that happened each day has been shown to improve people\'s mood over time.',
            'People remember the first and last items of a list best.',
            'Hearing your own name catches your attention even in a noisy room.',
            'Too many choices can make deciding harder; picking from a few is often easier.',
            'Naming a feeling out loud ("I am nervous") can make it a little easier to handle.',
            'Even a short walk in nature can lower stress.',
            'Laughing together makes people feel closer.'
        ]
    },
    {
        id: 'learning', title: 'Brain and learning', emoji: '🧠', facts: [
            'Without revision we forget much of what we learn within a day or two; reviewing it again soon makes it stick (the "forgetting curve").',
            'Your brain cannot really do two thinking tasks at once: it switches between them, and each switch costs time and focus.',
            'Explaining a topic to someone else helps you remember it better yourself.',
            'Studies suggest that writing notes by hand helps people understand and remember more than typing every word.',
            'Short breaks while studying help your brain store what you just learnt.',
            'Testing yourself is one of the best ways to learn: trying to recall something strengthens the memory more than re-reading it.',
            'Your brain keeps building new connections all your life, so you can learn a new skill or language at any age.',
            'Reading important points aloud helps you remember them better than reading silently.',
            'Mixing different kinds of problems in one session helps you learn better than doing one kind at a time.',
            'Cramming helps for a day; spreading study over days helps you remember for months.',
            'New ideas stick better when you link them to something you already know.',
            'Drawing a diagram or mind map uses words and pictures together, which makes memories stronger.',
            'Making mistakes while practising, then correcting them, helps you remember the right answer.',
            'A short nap of 10 to 20 minutes can make you more alert.'
        ]
    },
    {
        id: 'fun', title: 'Fun facts', emoji: '😄', facts: [
            'A shrimp\'s heart is in its head.',
            'Wombats make cube-shaped poop.',
            'Butterflies taste with their feet.',
            'It is almost impossible to hum while holding your nose. Try it!',
            'Most people cannot lick their own elbow.',
            'Scotland\'s national animal is the unicorn.',
            'The Eiffel Tower grows about 15 cm taller in summer, because the iron expands in the heat.',
            'Astronauts can grow up to about 5 cm taller in space, because their spine is not pressed down by gravity.',
            'A snail can have thousands of tiny teeth.',
            'Koalas sleep up to about 20 hours a day.',
            'Sloths can hold their breath longer than dolphins: up to about 40 minutes.',
            'Gentoo penguins give a pebble to the penguin they like.',
            'A group of owls is called a "parliament".',
            'Goats have rectangle-shaped pupils.',
            'Ketchup was sold as a medicine in the 1830s.',
            'A pineapple plant takes about two years to grow one pineapple.',
            'One man, Charles Osborne, had hiccups for 68 years.',
            'The man who designed the Pringles can asked for some of his ashes to be buried in one.',
            'Astronauts say space smells a bit like burnt metal or seared steak.',
            'A "jiffy" is a real unit of time: in computing it often means one-hundredth of a second.',
            'Flamingos are pink because of the food they eat.',
            'An ostrich\'s eye is bigger than its brain.',
            'Cats cannot taste sweet things.',
            'Bananas grow pointing upwards.',
            'Polar bears have black skin under their white-looking fur.',
            'Octopuses can taste with their arms.',
            'Rats laugh when they are tickled, at a pitch too high for us to hear.',
            'When dinosaurs lived, a day on Earth was a little shorter, about 23 and a half hours.'
        ]
    }
];

/** Where to paste a prompt: the AI tools that suit each one best (2026-12-07, the user: say which AI tool to use). */
export const AI_LINKS = {
    ChatGPT: 'https://chatgpt.com',
    Gemini: 'https://gemini.google.com',
    Claude: 'https://claude.ai',
    Perplexity: 'https://www.perplexity.ai',
    NotebookLM: 'https://notebooklm.google.com',
    'Google Search': 'https://www.google.com',
    Gamma: 'https://gamma.app',
    'GitHub Copilot': 'https://github.com/features/copilot'
};

/** Card title → the tools to use it in, best first. Covers "Using AI well" tips and every prompt. */
export const AI_PICKS = {
    // Using AI well
    'Give it a role, the task and the format': ['ChatGPT', 'Gemini', 'Claude'],
    'Let it quiz you': ['ChatGPT', 'Gemini'],
    'Ask for steps, not just the answer': ['ChatGPT', 'Gemini'],
    'Check the facts': ['Perplexity', 'Google Search'],
    'Paste your notes, ask for a summary': ['NotebookLM', 'Claude', 'ChatGPT'],
    'Ask for a study plan': ['ChatGPT', 'Gemini'],
    'Use it to improve your work, not replace it': ['Claude', 'ChatGPT'],
    // Prompts: Study
    'Explain it from the start': ['ChatGPT', 'Gemini'],
    'Make flashcards': ['NotebookLM', 'ChatGPT'],
    'Check my solution': ['ChatGPT', 'Gemini'],
    'Compare two ideas': ['ChatGPT', 'Perplexity'],
    'A trick to remember': ['ChatGPT', 'Gemini'],
    'Teach me with questions': ['ChatGPT', 'Gemini'],
    'Revise the night before': ['NotebookLM', 'ChatGPT'],
    // Writing
    'Improve my writing': ['Claude', 'ChatGPT'],
    'Make it shorter': ['Claude', 'ChatGPT'],
    'Plan an essay': ['ChatGPT', 'Claude'],
    'Make it formal': ['ChatGPT', 'Gemini'],
    'Write a presentation': ['Gamma', 'ChatGPT'],
    // Career
    'Résumé points from what I did': ['ChatGPT', 'Claude'],
    'Fit my résumé to a job': ['ChatGPT', 'Claude'],
    '"Tell me about yourself"': ['ChatGPT', 'Gemini'],
    'Mock HR interview': ['ChatGPT', 'Gemini'],
    'LinkedIn About section': ['ChatGPT', 'Claude'],
    'Cover letter': ['Claude', 'ChatGPT'],
    // Coding
    'Explain this code': ['ChatGPT', 'Claude', 'GitHub Copilot'],
    'Find the bug': ['Claude', 'ChatGPT'],
    'Test cases': ['GitHub Copilot', 'ChatGPT'],
    'How fast is it?': ['ChatGPT', 'Claude'],
    'Project ideas': ['ChatGPT', 'Gemini'],
    // Everyday
    'Help me decide': ['ChatGPT', 'Claude'],
    'Plan my week': ['Gemini', 'ChatGPT'],
    'Learn a skill in 30 days': ['ChatGPT', 'Gemini'],
    'Monthly budget': ['ChatGPT', 'Gemini'],
    'Explain a form or letter': ['ChatGPT', 'Gemini']
};

/**
 * Hacks (2026-12-08, the user: a Hacks section, "all hacks… productive and good… suitable for this website"):
 * everyday life hacks for college students, by topic. `today`: easy enough to try today.
 */
const HACK_GROUPS_RAW = [
    {
        id: 'study', title: 'Study', emoji: '📚', hacks: [
            { title: '25 minutes on, 5 off', body: 'Set a 25-minute timer and study only one thing. Take a 5-minute break, then repeat. After four rounds, take a longer break.', today: true },
            { title: 'Teach it to an empty chair', body: 'Explain the topic out loud as if to a friend. Where you get stuck is exactly what you have not understood yet.', today: true },
            { title: 'Hardest subject first', body: 'Your mind is freshest at the start. Do the subject you keep avoiding first, and the easy ones when you are tired.' },
            { title: 'Phone in another room', body: 'Even a phone lying face down pulls your attention. Put it out of reach while you study.', today: true },
            { title: 'Close the book and recall', body: 'After reading a page, close it and write down what you remember. Recalling beats re-reading.' },
            { title: 'Spaced revision', body: 'Revise a topic after 1 day, 3 days, 1 week and 1 month. Short reviews at growing gaps make it stick.' },
            { title: 'One-page summary per chapter', body: 'Squeeze each chapter onto a single page of key points and formulas. The night before the exam, read only these.' },
            { title: 'Study where you only study', body: 'Use the same desk or library seat for study, not the bed. Your brain starts linking that place with focus.' },
            { title: 'Write questions, not notes', body: 'Turn headings into questions ("What causes…?"). Answering them later is a ready-made test.' },
            { title: 'Start with 5 minutes', body: 'Cannot start? Promise yourself just 5 minutes. Once you begin, it is easy to keep going.', today: true },
            { title: 'Mix your topics', body: 'Switch between two or three topics in one session instead of one long block. Mixing helps you remember and apply better.' },
            { title: 'Draw it', body: 'Turn a process into a flowchart or a quick sketch. Pictures are easier to recall than paragraphs.' },
            { title: 'Use the margin for doubts', body: 'Mark a ? next to anything unclear and ask about all of them together in the next class.' },
            { title: 'Study in a group once a week', body: 'Explaining to friends and hearing their doubts fills gaps you did not know you had.' },
            { title: 'Revise before sleep', body: 'Go over your key points for 10 minutes before bed. Sleep helps lock them in.', today: true }
        ]
    },
    {
        id: 'time', title: 'Time', emoji: '⏰', hacks: [
            { title: 'The 2-minute rule', body: 'If something takes less than 2 minutes (replying, filing, washing a cup), do it now instead of writing it down.', today: true },
            { title: 'Plan tomorrow tonight', body: 'Before bed, write the 3 most important things for tomorrow. You start the day knowing what to do.', today: true },
            { title: 'Eat the frog', body: 'Do the task you dread most first thing. The rest of the day feels lighter.' },
            { title: 'Batch small jobs', body: 'Reply to all messages, pay bills and do errands together at one fixed time instead of all day long.' },
            { title: 'Name your alarms', body: 'Label alarms with what they are for ("Leave for lab", "Submit assignment") so you never wonder why it rang.' },
            { title: 'Deadline two days early', body: 'Write every deadline in your calendar two days before the real one. Surprises and slow Wi-Fi will not hurt you.' },
            { title: 'Time-block your day', body: 'Give each task a slot on the calendar, like a class. A task with a time gets done; a to-do list just grows.' },
            { title: 'Say no politely', body: '"I would love to, but I have a deadline this week" protects your time without hurting anyone.' },
            { title: 'Use waiting time', body: 'Keep a flashcard app or notes on your phone for bus rides and queues. Ten minutes a day adds up.', today: true },
            { title: 'One calendar for everything', body: 'Put classes, exams, deadlines and birthdays in one calendar app with reminders, not in your head.' },
            { title: 'Timebox your phone', body: 'Give social media a fixed slot, like 20 minutes after dinner, instead of checking it all day.' },
            { title: 'Weekly review on Sunday', body: 'Spend 15 minutes on Sunday looking at the week ahead: deadlines, tests and what to prepare.' },
            { title: 'Lay out tomorrow', body: 'Keep your bag, clothes and charger ready at night. Mornings become calm and quick.', today: true }
        ]
    },
    {
        id: 'exams', title: 'Exams', emoji: '📝', hacks: [
            { title: 'Sleep beats the all-nighter', body: 'Your brain stores what you learnt while you sleep. Seven hours before an exam is worth more than three extra hours of cramming.' },
            { title: 'Check everything a day early', body: 'Hall ticket, ID, pens, calculator and the route to the centre: pack and check them the evening before.', today: true },
            { title: 'Read the whole paper first', body: 'Spend the first 5 minutes reading every question and marking the ones you know best.' },
            { title: 'Easy questions first', body: 'Bank the sure marks early. It builds confidence and leaves the rest of the time for the hard ones.' },
            { title: 'Marks decide the minutes', body: 'Divide your time by marks: a 10-mark answer deserves about twice the time of a 5-mark one.' },
            { title: 'Leave 10 minutes to check', body: 'Stop writing 10 minutes before the end to check question numbers, units and anything left blank.' },
            { title: 'Old papers are gold', body: 'Solve the last 3–5 years of question papers. Topics and question styles repeat more than you think.' },
            { title: 'Write when you are stuck', body: 'Write the formula, a diagram or the first step anyway. Step marks add up.' },
            { title: 'Make a formula sheet', body: 'Write every formula of the subject on one sheet and read it daily in the last week.' },
            { title: 'Practise with a timer', body: 'Solve at least one full paper in exam time. You learn your speed before the real day.' },
            { title: 'Underline the key words', body: 'In each question, underline words like "compare", "explain" or "list" so you answer what is asked.' },
            { title: 'Neat diagrams win marks', body: 'Label diagrams clearly. In many subjects a good diagram earns marks even if the text is short.' },
            { title: 'Light food on exam day', body: 'Eat something light before the exam. A heavy meal makes you sleepy in the hall.', today: true }
        ]
    },
    {
        id: 'money', title: 'Money', emoji: '💰', hacks: [
            { title: 'The 50-30-20 split', body: 'Of what you get each month: 50% for needs, 30% for wants, 20% saved first, before you spend.' },
            { title: 'Wait 24 hours', body: 'Want something costing over ₹500? Wait a day. Most "must-have" feelings fade by tomorrow.', today: true },
            { title: 'Track for one week', body: 'Write down every rupee you spend for 7 days. Most people find one habit (snacks, rides, delivery) eating their money.', today: true },
            { title: 'Save first, spend the rest', body: 'Move your savings to a separate account the day money arrives. What is left is what you can spend.' },
            { title: 'Cook more, order less', body: 'Cutting even two food deliveries a week saves a surprising amount every month.' },
            { title: 'Split bills on the spot', body: 'Use a UPI split or a shared expense app right after a group outing, so no one has to chase money later.' },
            { title: 'Buy used books', body: 'Seniors, college groups and second-hand shops sell textbooks for a fraction of the price. Sell yours on too.' },
            { title: 'Never share an OTP', body: 'No bank, app or college will ever ask for your OTP or UPI PIN. Anyone who asks is a scammer.' },
            { title: 'Check subscriptions monthly', body: 'Look at your UPI autopay and app subscriptions every month and cancel the ones you do not use.', today: true },
            { title: 'Use student discounts', body: 'Always ask if there is a student price, and show your college ID. Many shops, software and events have one.' },
            { title: 'Keep an emergency fund', body: 'Save a little every month until you have enough to cover one month of expenses for surprises.' },
            { title: 'Cash for small spends', body: 'Paying cash for snacks makes spending feel real, so you spend less than with quick UPI taps.' },
            { title: 'Compare before you buy', body: 'Check prices on two or three sites and read the reviews before buying anything costly.' },
            { title: 'Check links before you pay', body: 'Never pay through links in messages promising prizes, jobs or refunds. Open the official app instead.' }
        ]
    },
    {
        id: 'health', title: 'Health', emoji: '💪', hacks: [
            { title: 'The 20-20-20 rule', body: 'Every 20 minutes at a screen, look at something 20 feet away for 20 seconds. Your eyes will thank you.', today: true },
            { title: 'Water first thing', body: 'Drink a glass of water as soon as you wake up, and keep a bottle on your desk all day.', today: true },
            { title: 'Same sleep time daily', body: 'Sleeping and waking at the same time, even on Sundays, gives you more energy than sleeping in.' },
            { title: 'Move every hour', body: 'Stand up, stretch or walk for 2 minutes every hour of sitting. Set a reminder if you forget.' },
            { title: 'No screens before bed', body: 'Put the phone away 30 minutes before sleep. You fall asleep faster and wake up fresher.' },
            { title: 'A 10-minute walk after meals', body: 'A short walk after eating helps digestion and keeps afternoon sleepiness away.' },
            { title: 'Breathe 4-7-8 when stressed', body: 'Breathe in for 4 counts, hold for 7, breathe out for 8. Repeat 4 times to calm down before an exam or interview.' },
            { title: 'Sit up straight at the laptop', body: 'Raise the screen to eye level with a few books, and keep your feet flat. Your neck and back will hurt less.' },
            { title: 'Sunlight in the morning', body: 'Ten minutes of morning sunlight helps you wake up and sleep better at night.', today: true },
            { title: 'Stairs, not the lift', body: 'Take the stairs for one or two floors. Small moves add up through the day.', today: true },
            { title: 'Wash hands before eating', body: 'The simplest way to avoid stomach and cold infections in a hostel or canteen.' },
            { title: 'Power nap, not a long nap', body: 'A 15 to 20 minute nap refreshes you; a long afternoon nap leaves you groggy.' },
            { title: 'Keep a small first-aid kit', body: 'Plasters, paracetamol, ORS, antiseptic cream and your own medicines, in one pouch.' }
        ]
    },
    {
        id: 'food', title: 'Food', emoji: '🍳', hacks: [
            { title: 'Overnight oats', body: 'Soak oats in milk or curd with fruit at night. Breakfast is ready in the morning, no cooking needed.', today: true },
            { title: 'Cheap protein', body: 'Eggs, peanuts, chana, dal, paneer and curd give good protein without spending much.' },
            { title: 'Kettle meals', body: 'An electric kettle can make poha, oats, Maggi and boiled eggs: handy in a hostel.' },
            { title: 'Healthy snacks in reach', body: 'Keep fruit, roasted chana or makhana at your desk so you are not tempted by chips.' },
            { title: 'Cook once, eat twice', body: 'Make double and keep half for the next meal. It saves time, gas and money.' },
            { title: 'Do not study hungry', body: 'An empty stomach kills focus. Eat a light snack before a long study session.' },
            { title: 'Keep bananas fresh longer', body: 'Wrap the stem of the bunch in a plastic bag or foil and they ripen more slowly.' },
            { title: 'Revive stale bread or biscuits', body: 'Warm them for a few seconds on a hot tawa to make them crisp again.' },
            { title: 'Eat a proper breakfast', body: 'Breakfast keeps your focus up in morning classes. Even curd and fruit is better than nothing.', today: true },
            { title: 'Add one fruit a day', body: 'Keep a banana, apple or seasonal fruit in your bag for a cheap, healthy snack.' },
            { title: 'Store leftovers in time', body: 'Put cooked food in the fridge within two hours. Leaving it out too long is how food spoils.' },
            { title: 'Read the label', body: 'Check sugar and the ingredient list on packed foods. The first ingredients are what it mostly contains.' },
            { title: 'Drink water before you snack', body: 'Often you are thirsty, not hungry. Drink a glass of water first and wait a few minutes.' }
        ]
    },
    {
        id: 'room', title: 'Room & clothes', emoji: '🏠', hacks: [
            { title: 'Roll, do not fold', body: 'Rolled clothes take less space in a bag or cupboard and wrinkle less.' },
            { title: 'Five-minute reset', body: 'Spend 5 minutes every night putting things back. You will wake up to a clean desk.', today: true },
            { title: 'Binder clips for cables', body: 'Clip binder clips to the desk edge and thread charger cables through them so they never fall behind.' },
            { title: 'Soap in the cupboard', body: 'An unwrapped bar of soap in the cupboard keeps clothes smelling fresh.' },
            { title: 'Iron with a hot steel tumbler', body: 'No iron? Fill a steel tumbler with hot water and press it over the creases.' },
            { title: 'One in, one out', body: 'When you buy a new piece of clothing, give one old piece away. Your cupboard never overflows.' },
            { title: 'Hang clothes straight after washing', body: 'Shake them out and hang them flat. Most creases disappear on their own.' },
            { title: 'Label your chargers', body: 'Put a small sticker or tape with your name on chargers and earphones. They come back to you in a hostel.' },
            { title: 'A place for everything', body: 'Keep keys, ID and wallet in the same spot every day. You will never search for them again.', today: true },
            { title: 'Use the back of the door', body: 'An over-door hook or hanger holds towels, bags and jackets without using floor space.' },
            { title: 'Wash a few clothes daily', body: 'Washing small loads often beats one huge pile at the weekend.' },
            { title: 'Shoe-box drawers', body: 'Old shoe boxes make free drawer dividers for socks, chargers and stationery.' },
            { title: 'Air the room daily', body: 'Open windows for a few minutes every morning to let in fresh air and keep smells away.' }
        ]
    },
    {
        id: 'travel', title: 'Travel', emoji: '🚆', hacks: [
            { title: 'Book trains early', body: 'IRCTC opens bookings 60 days ahead. Book holiday trains as soon as the window opens.' },
            { title: 'Tatkal timings', body: 'Tatkal opens a day before travel: 10 AM for AC classes, 11 AM for non-AC. Log in early with passenger details saved.' },
            { title: 'Keep IDs on your phone', body: 'Keep your Aadhaar, college ID and tickets in DigiLocker or your phone, plus one paper copy in your bag.', today: true },
            { title: 'Pack the night before', body: 'Make a checklist on your phone and reuse it every trip: charger, ID, medicines, earphones.' },
            { title: 'Chargers in a glasses case', body: 'An old glasses case or pouch keeps chargers and earphones untangled in your bag.' },
            { title: 'Download maps offline', body: 'In Google Maps, download the area before you travel. Directions work even without network.' },
            { title: 'Share live location', body: 'On a late or long trip, share your live location with family or a friend until you reach.' },
            { title: 'Carry a small power bank', body: 'A charged power bank means your ticket, map and UPI never die on the way.' },
            { title: 'Check PNR and platform', body: 'Check your PNR status and the platform on the official app before leaving for the station.' },
            { title: 'Carry a water bottle', body: 'Refill it at stations and airports instead of buying bottles all the way.' },
            { title: 'Keep some cash', body: 'Network and UPI can fail on the way. Keep a little cash for autos, food and emergencies.', today: true },
            { title: 'Use official apps only', body: 'Book tickets, cabs and buses only from official apps and websites to avoid fake agents.' },
            { title: 'Photograph your parking', body: 'Take a quick photo of where you parked and the bay number. No more hunting later.' }
        ]
    },
    {
        id: 'gadgets', title: 'Phone & laptop', emoji: '🔋', hacks: [
            { title: 'Charge between 20% and 80%', body: 'Batteries last longer when you avoid draining to 0% or sitting at 100% for hours.' },
            { title: 'Restart once a week', body: 'A weekly restart clears memory and fixes most slow or glitchy phones and laptops.', today: true },
            { title: 'Back up photos and notes', body: 'Turn on Google Photos or iCloud backup, and keep assignments in Drive. A lost phone then costs only the phone.' },
            { title: 'Clean the charging port', body: 'Phone charging loose? Gently clear lint from the port with a wooden toothpick (never metal).' },
            { title: 'Turn off startup apps', body: 'Slow laptop? Stop apps opening at start-up: Task Manager → Startup on Windows, Login Items on Mac.' },
            { title: 'Free up storage', body: 'Delete WhatsApp forwards, old downloads and duplicate photos every month. A full phone is a slow phone.' },
            { title: 'Turn on Find My Device', body: 'Switch on Find My Device (Android) or Find My (iPhone) now, before you ever lose your phone.', today: true },
            { title: 'Use a screen lock and app lock', body: 'A PIN or fingerprint on your phone, and a lock on UPI and banking apps, protects your money if the phone is lost.' },
            { title: 'Use dark mode at night', body: 'Dark mode is easier on the eyes in the dark and saves battery on OLED screens.' },
            { title: 'Update apps and the system', body: 'Updates fix security holes. Turn on automatic updates on your phone and laptop.', today: true },
            { title: 'Clean your screen properly', body: 'Use a soft microfibre cloth, slightly damp. Never spray liquid straight onto the screen.' },
            { title: 'Keep the laptop on a hard surface', body: 'Using a laptop on a bed or pillow blocks its vents and makes it overheat.' },
            { title: 'Name your files clearly', body: 'Name files like "DBMS_Assignment2_Final" so you can find them in seconds later.', today: true }
        ]
    },
    {
        id: 'social', title: 'People & confidence', emoji: '🤝', hacks: [
            { title: 'Remember names', body: 'Repeat a new name when you hear it ("Nice to meet you, Riya") and use it once more before you leave.' },
            { title: 'Ask a question back', body: 'In any conversation, end your answer with a question. People enjoy talking to someone who is curious.' },
            { title: 'Power pose before presenting', body: 'Stand tall with your shoulders back for two minutes before a presentation or interview. You will feel steadier.' },
            { title: 'Write emails with the ask first', body: 'Put what you need in the first line, then the details. Teachers and recruiters read faster and reply sooner.' },
            { title: 'Practise in front of the camera', body: 'Record yourself answering an interview question once. You will spot filler words and habits at once.' },
            { title: 'Thank people the same day', body: 'A short thank-you message after help, an interview or a favour makes people remember you well.' },
            { title: 'Pause instead of "umm"', body: 'When you need a moment to think, stay silent for a second. A pause sounds confident; fillers do not.' },
            { title: 'Listen more than you talk', body: 'Let the other person finish before replying. People feel heard and like you more.' },
            { title: 'Smile and make eye contact', body: 'A smile and eye contact in the first few seconds make a warm first impression.', today: true },
            { title: 'Join one club', body: 'A club or team is the easiest way to make friends who share your interests.' },
            { title: 'Apologise simply', body: '"Sorry, I was wrong" works better than long explanations. Then fix what you can.' },
            { title: 'Give a real compliment', body: 'Praise something specific ("Your slides were very clear") instead of a general "nice".' }
        ]
    },
    {
        id: 'safety', title: 'Safety', emoji: '🛡️', hacks: [
            { title: 'Turn on two-step verification', body: 'Add a second step (a code or prompt) to your email, Instagram and other accounts. A stolen password is then not enough.', today: true },
            { title: 'Different password for each account', body: 'Use a password manager or a long passphrase. One leaked password then cannot open everything.' },
            { title: 'Save emergency numbers', body: 'Save 112 (emergency), your college office, warden and a family member on speed dial.', today: true },
            { title: 'Set emergency info on your lock screen', body: 'Add your blood group and an emergency contact to Medical ID (iPhone) or Emergency information (Android).' },
            { title: 'Check before you click', body: 'Strange links, "you won a prize" messages and urgent bank warnings are usually scams. Open the official app instead.' },
            { title: 'Share your plan for late nights', body: 'Tell a friend where you are going and when you will be back, and share live location if it is late.' },
            { title: 'Lock your screen when you leave', body: 'Press Win + L (Windows) or Ctrl + ⌘ + Q (Mac) whenever you step away from a shared computer.' },
            { title: 'Cover your PIN', body: 'Hide the keypad with your hand at ATMs and card machines, and never let anyone "help" you there.' }
        ]
    },
    {
        id: 'mind', title: 'Mind & mood', emoji: '🧠', hacks: [
            { title: 'Write three good things', body: 'Before sleep, write three things that went well today. It slowly trains your mind to notice the good.', today: true },
            { title: 'Name the feeling', body: 'Saying "I feel anxious" or "I feel angry" out loud makes the feeling easier to handle.' },
            { title: 'Brain dump when worried', body: 'Write down everything on your mind on one page. Worries feel smaller on paper than in your head.', today: true },
            { title: 'Take a walk to reset', body: 'A 10-minute walk outside clears your head faster than scrolling your phone.' },
            { title: 'Compare with your old self', body: 'Compare yourself with who you were last month, not with others on social media.' },
            { title: 'Talk to someone', body: 'Feeling low for days? Talk to a friend, family member or your college counsellor. Asking for help is strong, not weak.' },
            { title: 'Small wins every day', body: 'Finish one small task early in the day. The feeling of progress carries you through the rest.' },
            { title: 'Limit news and doomscrolling', body: 'Set a time limit on apps that leave you feeling worse. Your mood improves when the feed stops.' }
        ]
    },
    {
        id: 'career', title: 'Career & internships', emoji: '💼', hacks: [
            { title: 'Keep a wins list', body: 'Write down every project, prize and responsibility as it happens. Your résumé will write itself later.', today: true },
            { title: 'One-page résumé', body: 'As a student, keep your résumé to one clean page with your best work first.' },
            { title: 'Build a small project', body: 'One real project you can show (an app, a website, a report) speaks louder than a list of courses.' },
            { title: 'Update LinkedIn every semester', body: 'Add new skills, projects and certificates each semester, with a clear photo and headline.' },
            { title: 'Apply early and often', body: 'Apply to internships as soon as they open, and to many of them. Rejections are normal; keep going.' },
            { title: 'Research before an interview', body: 'Read about the company, its products and the role for 20 minutes. It shows in your answers.' },
            { title: 'Prepare three stories', body: 'Have three short real stories ready: a challenge you solved, a team you worked in, something you learnt from a mistake.' },
            { title: 'Follow up politely', body: 'No reply in a week? Send one short, polite follow-up email. Many offers come after a reminder.' }
        ]
    },
    {
        id: 'online', title: 'Online life', emoji: '🌐', hacks: [
            { title: 'Mute, do not just scroll', body: 'Mute groups and accounts that distract you. You still stay in them without the noise.', today: true },
            { title: 'Turn off most notifications', body: 'Keep notifications only for calls, messages from people and important apps. Everything else can wait.', today: true },
            { title: 'Think before you post', body: 'Anything posted can be screenshotted. Ask: would I be fine if a recruiter saw this?' },
            { title: 'Keep your profiles private', body: 'Set personal accounts to private and check who can see your phone number and photos.' },
            { title: 'Check before you forward', body: 'Search a shocking message or photo before forwarding it. Many viral posts are fake.' },
            { title: 'Use screen-time reports', body: 'Check your weekly screen-time report. Seeing the hours is often enough to cut down.' },
            { title: 'Unsubscribe from spam emails', body: 'Click "unsubscribe" at the bottom of promo emails once, instead of deleting them every day.' },
            { title: 'Log out on shared computers', body: 'Always log out of email and accounts on lab or cyber-café computers, and do not save passwords there.' }
        ]
    },
    {
        id: 'habits', title: 'Habits', emoji: '🌱', hacks: [
            { title: 'Start tiny', body: 'Want to read daily? Start with one page. Tiny habits are easy to keep and grow on their own.', today: true },
            { title: 'Stack a new habit', body: 'Attach a new habit to an old one: "After brushing my teeth, I will revise five flashcards."' },
            { title: 'Never miss twice', body: 'Missing one day is fine. Missing two days in a row is how habits break, so get back the next day.' },
            { title: 'Make it easy to start', body: 'Keep the book on your pillow and the water bottle on your desk. Less effort, more doing.' },
            { title: 'Track it on a calendar', body: 'Put a tick on each day you do the habit. Not breaking the chain becomes its own motivation.', today: true },
            { title: 'Remove the trigger', body: 'Keep the phone charger outside the bedroom if you scroll at night. Make the bad habit harder.' },
            { title: 'Same time, same place', body: 'Do your habit at the same time and place each day so it becomes automatic.' },
            { title: 'Reward yourself', body: 'After a week of keeping a habit, give yourself a small treat. Your brain learns to want it.' }
        ]
    }
];
const HACK_ORDER = ['study', 'time', 'exams', 'habits', 'mind', 'health', 'food', 'money', 'safety', 'online', 'gadgets', 'career', 'social', 'room', 'travel'];
export const HACK_GROUPS = [...HACK_GROUPS_RAW].sort((a, b) => HACK_ORDER.indexOf(a.id) - HACK_ORDER.indexOf(b.id));
export const ALL_HACKS = HACK_GROUPS.flatMap((g) => g.hacks.map((h) => ({ ...h, group: g.title, emoji: g.emoji })));
