/**
 * Linguistic Ability — Reading and Writing lessons (seed content).
 *
 * learn:    the passage or story to read
 * quiz:     comprehension questions on it (scored)
 * writing:  practice tasks, each with a model answer
 *   jumbled    words[] to put in order; checked against answer / accepted
 *   sentence   make one sentence with mustInclude words; rule-checked
 *   paragraph, email, letter
 *              open-ended: rule-based feedback (writingCheck.js), the model
 *              answer to compare with, and a copy sent for teacher review
 */
const mcq = (id, prompt, options, answer, explanation) => ({ id, type: 'mcq', prompt, options, answer, explanation });

module.exports = [
    {
        // Was "My Morning" (Kavya wakes at six, brushes her teeth, drinks milk, takes the bus at eight) until 2026-12-01 —
        // the user: "if any story is repeat, correct it": "Ravi's Day" (topics/daily.js, the "My day" unit) told the same
        // morning again. Now on its own unit's words (Food, size and feelings: food, happy, big, small); seed.js replaces
        // it where unedited.
        seedKey: 'reading-beginner-1', module: 'reading', level: 'beginner', order: 1,
        title: 'The Big Jackfruit',
        summary: 'A short story about a very big jackfruit and a happy family.',
        learn: {
            intro: 'Read the passage slowly. Then answer the questions.',
            passage: {
                title: 'The Big Jackfruit',
                text: 'Kavya lives in Hubballi with her family. There is a jackfruit tree behind their house. One morning, her father saw a very big jackfruit on the tree. It was too big for one person to carry, so Kavya and her father carried it together. Her little brother, Chintu, wanted to help, but he was too small. In the kitchen, their mother cut the jackfruit. Inside, there were many sweet yellow pieces. The family ate some for lunch and gave the rest to their neighbours. Everyone was happy. "A big fruit for a big family!" said Kavya\'s father.'
            }
        },
        quiz: [
            mcq('q1', 'Where does Kavya live?', ['Hubballi', 'Mysuru', 'Mangaluru', 'Belagavi'], 'Hubballi', '"Kavya lives in Hubballi with her family."'),
            mcq('q2', 'Where is the jackfruit tree?', ['Behind their house', 'In the market', 'Near the bus stand', 'At the college'], 'Behind their house', '"There is a jackfruit tree behind their house."'),
            mcq('q3', 'Why did Kavya and her father carry the jackfruit together?', ['It was too big for one person', 'It was very small', 'Kavya was ill', 'Their mother was not at home'], 'It was too big for one person', '"It was too big for one person to carry."'),
            mcq('q4', 'Why could Chintu not help?', ['He was too small', 'He was asleep', 'He was at school', 'He did not like jackfruit'], 'He was too small', '"…he wanted to help, but he was too small."'),
            mcq('q5', 'How did everyone feel at the end?', ['Happy', 'Angry', 'Sad', 'Tired'], 'Happy', '"Everyone was happy."')
        ],
        writing: [
            { id: 'w1', type: 'jumbled', prompt: 'Put the words in order.', words: ['is', 'The jackfruit', 'big', 'very'], answer: 'The jackfruit is very big.', model: 'The jackfruit is very big.' },
            { id: 'w2', type: 'jumbled', prompt: 'Put the words in order.', words: ['too', 'He', 'small', 'was'], answer: 'He was too small.', model: 'He was too small.' },
            { id: 'w3', type: 'sentence', prompt: 'Make one sentence with the word "happy".', mustInclude: ['happy'], minWords: 4, model: 'I feel happy when I play with my brother.' },
            { id: 'w4', type: 'paragraph', prompt: 'Write 4 or 5 sentences about your favourite food.', minWords: 30, model: 'My favourite food is masala dosa. My mother makes it every Sunday. A masala dosa is big and crispy, and the potato inside is soft. I eat it with coconut chutney. I am always happy on Sundays because of this food.', checklist: ['Each sentence starts with a capital letter', 'Each sentence ends with a full stop', 'My paragraph has a clear first and last sentence'] }
        ]
    },
    {
        seedKey: 'reading-beginner-2', module: 'reading', level: 'beginner', order: 2,
        title: 'The Kind Shopkeeper',
        summary: 'A short story about kindness in a village shop.',
        learn: {
            intro: 'Read the story. Think about what kind of person Raju is.',
            passage: {
                title: 'The Kind Shopkeeper',
                text: 'Raju has a small shop in a village. He sells rice, sugar, soap and biscuits. One evening, an old woman came to his shop. She wanted to buy rice, but she did not have enough money. Raju smiled and gave her the rice. "You can pay me later," he said. The next week, the old woman came back with the money and a basket of fresh vegetables from her garden. "Thank you for your kindness," she said. Raju was very happy.'
            }
        },
        quiz: [
            mcq('q1', 'What does Raju sell?', ['Rice, sugar, soap and biscuits', 'Clothes and shoes', 'Books and pens', 'Only fruits'], 'Rice, sugar, soap and biscuits', '"He sells rice, sugar, soap and biscuits."'),
            mcq('q2', 'Why could the old woman not buy the rice at first?', ['She did not have enough money', 'The shop was closed', 'Raju had no rice', 'She forgot her bag'], 'She did not have enough money', '"She did not have enough money."'),
            mcq('q3', 'What did Raju say to her?', ['"You can pay me later."', '"Please go away."', '"The rice is finished."', '"Come back tomorrow."'], '"You can pay me later."', 'He trusted her to pay later.'),
            mcq('q4', 'What did the woman bring the next week?', ['The money and fresh vegetables', 'Only flowers', 'A new bag', 'Nothing'], 'The money and fresh vegetables', 'She paid him and thanked him with vegetables from her garden.'),
            mcq('q5', 'Which word best describes Raju?', ['Kind', 'Angry', 'Lazy', 'Rude'], 'Kind', 'He helped the old woman even when she could not pay.')
        ],
        writing: [
            { id: 'w1', type: 'jumbled', prompt: 'Put the words in order.', words: ['a', 'Raju', 'shop', 'has', 'small'], answer: 'Raju has a small shop.', model: 'Raju has a small shop.' },
            { id: 'w2', type: 'sentence', prompt: 'Make one sentence with the word "kind".', mustInclude: ['kind'], minWords: 4, model: 'My grandmother is very kind to everyone.' },
            { id: 'w3', type: 'paragraph', prompt: 'Write a short message (3 or 4 sentences) to thank a friend who helped you.', minWords: 20, model: 'Dear Meena, thank you for helping me with my project yesterday. Your ideas were very useful. I could finish it on time because of you. You are a true friend.', checklist: ['I said thank you clearly', 'I said what my friend did', 'I ended in a friendly way'] }
        ]
    },
    {
        // Was "Every Drop Counts" (saving water) until 2026-11-27 — the user: "did you repeat this lesson? don't repeat the
        // same lesson in units": its leaking taps, tankers and rainwater came again in "A Greener Campus" (topics/planet.js).
        // Now on its own unit's words (Feelings: patient, grateful, anxious, generous); seed.js replaces it where unedited.
        seedKey: 'reading-intermediate-1', module: 'reading', level: 'intermediate', order: 1,
        title: 'The Puppy in the Rain',
        summary: 'A story about a student, a hurt puppy and the people who helped.',
        learn: {
            intro: 'Read the story. Notice how each person feels, and what each one does.',
            passage: {
                title: 'The Puppy in the Rain',
                text: 'One evening in July, Kiran was walking home from college in Dharwad when it started to rain heavily. Near the bus stop, he heard a soft cry. A small puppy was lying under a bench, and its leg was bleeding. Kiran felt anxious because he did not know what to do. He wrapped the puppy in his jacket and carried it to an animal clinic nearby. The clinic was crowded, but the doctor was very patient. She cleaned the wound slowly and spoke gently to the puppy while she worked. When Kiran asked how much he had to pay, the doctor smiled and said, "Nothing. You have already done the hard part." Kiran was very grateful. His neighbour, Mrs Fernandes, was generous too: she gave him an old basket and a warm blanket for the puppy. Today, the puppy follows Kiran everywhere. He has named her Malli.'
            }
        },
        quiz: [
            mcq('q1', 'Where did Kiran find the puppy?', ['Under a bench near the bus stop', 'In his college', 'Inside the clinic', 'In his neighbour\'s garden'], 'Under a bench near the bus stop', '"Near the bus stop… a small puppy was lying under a bench."'),
            mcq('q2', 'Why did Kiran feel anxious?', ['He did not know what to do', 'He was late for college', 'He had lost his jacket', 'He was afraid of dogs'], 'He did not know what to do', '"Kiran felt anxious because he did not know what to do."'),
            mcq('q3', 'How did the doctor show that she was patient?', ['She cleaned the wound slowly and spoke gently', 'She asked Kiran to come back the next day', 'She sent Kiran away', 'She worked very fast'], 'She cleaned the wound slowly and spoke gently', 'She took her time: "She cleaned the wound slowly and spoke gently to the puppy."'),
            mcq('q4', 'In the story, "generous" means…', ['Happy to give to others', 'Afraid of animals', 'Very angry', 'Always busy'], 'Happy to give to others', 'Mrs Fernandes gave Kiran a basket and a blanket for the puppy: she was happy to give.'),
            mcq('q5', 'What does the story teach us?', ['Small acts of kindness can save a life', 'Animals are dangerous', 'Doctors are always busy', 'Never walk in the rain'], 'Small acts of kindness can save a life', 'Kiran, the doctor and Mrs Fernandes each did something kind, and the puppy was saved.')
        ],
        writing: [
            { id: 'w1', type: 'jumbled', prompt: 'Put the words in order.', words: ['the puppy', 'carried', 'Kiran', 'to the clinic'], answer: 'Kiran carried the puppy to the clinic.', model: 'Kiran carried the puppy to the clinic.' },
            { id: 'w2', type: 'sentence', prompt: 'Join these two sentences with "because": "Kiran was grateful." "The doctor did not take any money."', mustInclude: ['because'], minWords: 6, model: 'Kiran was grateful because the doctor did not take any money.' },
            { id: 'w3', type: 'paragraph', prompt: 'In 60 to 80 words, write about a time when someone was patient or generous with you. Say what happened and how you felt.', minWords: 60, model: 'When I was in the ninth standard, I was very anxious about mathematics. My neighbour, Suresh, is an engineer, and he offered to help me. Every Sunday, he sat with me and explained each problem slowly. When I made mistakes, he never got angry. He was always patient, and he never took any money. After three months, I passed my exam with good marks. I am still grateful to him for his time.', checklist: ['I used past tense verbs like went and saw', 'Each sentence starts with a capital letter', 'Each sentence ends with a full stop', 'My paragraph has a clear first and last sentence'] }
        ]
    },
    {
        seedKey: 'reading-intermediate-2', module: 'reading', level: 'intermediate', order: 2,
        title: 'Asha\'s Interview',
        summary: 'A story about a student\'s first job interview.',
        learn: {
            intro: 'Read the story. Notice what Asha does to prepare and how she answers.',
            passage: {
                title: 'Asha\'s Interview',
                text: 'Asha had her first job interview at a bank in Bengaluru. She woke up early, wore a neat salwar kameez and reached the office fifteen minutes before time. While she was waiting, she felt nervous, so she took a few deep breaths and read her notes again. The manager asked her about her studies, her strengths and why she wanted to work in a bank. Asha answered honestly and gave examples from her college projects. When the manager asked a question she could not answer, she said, "I\'m not sure, but I would like to learn about it." At the end, the manager smiled and said, "We like your honesty." Two days later, Asha received an email offering her the job.'
            }
        },
        quiz: [
            mcq('q1', 'When did Asha reach the office?', ['Fifteen minutes before time', 'Just in time', 'Late', 'One hour early'], 'Fifteen minutes before time', 'She "reached the office fifteen minutes before time".'),
            mcq('q2', 'What did Asha do when she felt nervous?', ['She took deep breaths and read her notes', 'She left the office', 'She called her friend', 'She ate something'], 'She took deep breaths and read her notes', 'This is what the story says she did.'),
            mcq('q3', 'How did Asha answer the questions?', ['Honestly, with examples', 'With jokes', 'Angrily', 'In one word'], 'Honestly, with examples', 'She "answered honestly and gave examples from her college projects".'),
            mcq('q4', 'What did Asha say when she did not know an answer?', ['That she was not sure but wanted to learn', 'She made up an answer', 'She stayed silent', 'She changed the topic'], 'That she was not sure but wanted to learn', '"I\'m not sure, but I would like to learn about it."'),
            mcq('q5', 'What does the story teach us?', ['Honesty and preparation help in interviews', 'Interviews are easy', 'Never answer questions', 'Wear expensive clothes'], 'Honesty and preparation help in interviews', 'Asha prepared, stayed calm and was honest, and she got the job.')
        ],
        writing: [
            { id: 'w1', type: 'jumbled', prompt: 'Put the words in order.', words: ['honestly', 'She', 'the questions', 'answered'], answer: 'She answered the questions honestly.', model: 'She answered the questions honestly.' },
            // On the story's own topic (2026-11-19, the user: "one topic in a unit — ask on it"; was a leave request to a teacher).
            { id: 'w2', type: 'email', prompt: 'Imagine you are Asha and you got the job. Write an email to the bank manager: thank them for the interview and say that you accept the job. Include a subject line.', minWords: 45, model: 'Subject: Thank you for the job offer\n\nDear Sir,\n\nThank you for meeting me for the interview on Monday. I am very happy that you have offered me the job at your bank. I am writing to say that I accept the offer. I can join on 1 July. Could you please tell me if I need to bring any documents?\n\nThank you again for this chance.\n\nYours sincerely,\nAsha R.', checklist: ['I wrote a clear subject line', 'I greeted the manager politely', 'I thanked them for the interview', 'I said that I accept the job', 'I ended with "Yours sincerely" and my name'] }
        ]
    },
    {
        seedKey: 'reading-advanced-1', module: 'reading', level: 'advanced', order: 1,
        title: 'Learning in the Digital Age',
        summary: 'An article on the benefits and challenges of online learning.',
        learn: {
            intro: 'Read the article closely. Some questions ask about the writer\'s opinion, not just the facts.',
            passage: {
                title: 'Learning in the Digital Age',
                text: 'Over the past decade, smartphones and affordable internet have changed the way students in India learn. A student in a small town can now watch lectures by experienced teachers, practise mock tests and join online study groups. This has made quality education more accessible than ever before. However, digital learning also brings challenges. Constant notifications can distract learners, and not every household has a stable internet connection or a device for each child. Experts suggest that students should set clear goals, switch off unnecessary alerts and combine online resources with traditional methods such as reading books and discussing ideas with teachers. When used wisely, technology can be a powerful partner in learning rather than a replacement for discipline and curiosity.'
            }
        },
        quiz: [
            mcq('q1', 'What has made quality education more accessible?', ['Smartphones and affordable internet', 'More schools in cities', 'Cheaper books', 'Longer holidays'], 'Smartphones and affordable internet', 'The first sentence gives this.'),
            mcq('q2', 'Which is mentioned as a challenge of digital learning?', ['Notifications that distract learners', 'Too many teachers', 'Expensive textbooks', 'Short lectures'], 'Notifications that distract learners', '"Constant notifications can distract learners."'),
            mcq('q3', 'In the passage, "accessible" means…', ['Easy to reach or use', 'Very expensive', 'Hard to understand', 'Not allowed'], 'Easy to reach or use', 'A student in a small town can now reach good teaching.'),
            mcq('q4', 'What do experts suggest?', ['Set goals and combine online and traditional learning', 'Stop using phones completely', 'Study only online', 'Avoid teachers'], 'Set goals and combine online and traditional learning', 'The passage lists clear goals, fewer alerts and mixing methods.'),
            mcq('q5', 'What is the writer\'s overall view of technology?', ['It helps if it is used wisely', 'It is harmful', 'It should replace teachers', 'It is unimportant'], 'It helps if it is used wisely', '"When used wisely, technology can be a powerful partner in learning."')
        ],
        writing: [
            { id: 'w1', type: 'sentence', prompt: 'Write one complex sentence about online learning using "although".', mustInclude: ['although'], minWords: 8, model: 'Although online classes are convenient, students need discipline to benefit from them.' },
            { id: 'w2', type: 'letter', prompt: 'Write a formal letter to your Principal requesting that the college library stay open until 8 p.m. during the exam weeks.', minWords: 80, model: 'To\nThe Principal,\nGovernment First Grade College, Mysuru\n\n10 March 2026\n\nSubject: Request to extend library hours during examinations\n\nRespected Sir,\n\nI am writing on behalf of the final-year students of our college. Our semester examinations begin on 1 April, and many of us do not have a quiet place to study at home. The library closes at 5 p.m., which leaves very little time after classes.\n\nWe kindly request you to keep the library open until 8 p.m. during the exam weeks. We promise to maintain silence and take care of the books.\n\nThank you for considering our request.\n\nYours faithfully,\nRahul K.\nFinal Year BSc', checklist: ['I wrote the address, date and subject', 'I used a formal greeting (Respected Sir / Madam)', 'I gave reasons for the request', 'I ended with "Yours faithfully" and my name'] }
        ]
    },
    {
        seedKey: 'reading-advanced-2', module: 'reading', level: 'advanced', order: 2,
        title: 'Teamwork at Work',
        summary: 'An article on what makes teams work well.',
        learn: {
            intro: 'Read the article. Note the qualities of a good team member.',
            passage: {
                title: 'Teamwork at Work',
                text: 'In most workplaces today, projects are completed by teams rather than individuals. A good team member does more than finish their own tasks. They communicate clearly, share updates on time and ask for help before a small problem becomes a big one. Disagreements are normal when people with different ideas work together. What matters is how they are handled. Effective teams listen to every member, focus on the problem instead of the person, and agree on a decision even if not everyone gets their way. Research shows that teams in which members feel safe to speak up make fewer mistakes and are more creative. For young professionals, learning to collaborate is therefore as important as technical skill.'
            }
        },
        quiz: [
            mcq('q1', 'According to the passage, what does a good team member do?', ['Communicates clearly and shares updates', 'Works alone', 'Avoids asking for help', 'Argues with everyone'], 'Communicates clearly and shares updates', 'The passage lists clear communication and timely updates.'),
            mcq('q2', 'How do effective teams handle disagreements?', ['They focus on the problem, not the person', 'They ignore them', 'The manager shouts', 'They remove members'], 'They focus on the problem, not the person', '"…focus on the problem instead of the person."'),
            mcq('q3', 'Teams in which members feel safe to speak up…', ['make fewer mistakes and are more creative', 'work more slowly', 'fail more often', 'need more managers'], 'make fewer mistakes and are more creative', 'This is what the research in the passage shows.'),
            mcq('q4', 'In the passage, "collaborate" means…', ['Work together', 'Compete', 'Complain', 'Leave'], 'Work together', 'To collaborate is to work together with others.'),
            mcq('q5', 'What is the main message?', ['Teamwork skills are as important as technical skills', 'Only technical skills matter', 'Teams are not useful', 'Disagreements must be avoided at any cost'], 'Teamwork skills are as important as technical skills', 'The last sentence states it.')
        ],
        writing: [
            { id: 'w1', type: 'jumbled', prompt: 'Put the words in order.', words: ['every member', 'Effective', 'listen to', 'teams'], answer: 'Effective teams listen to every member.', model: 'Effective teams listen to every member.' },
            { id: 'w2', type: 'email', prompt: 'Write a professional email to an HR manager following up on the internship application you sent two weeks ago.', minWords: 70, model: 'Subject: Follow-up on internship application – Data Analyst Intern\n\nDear Ms Rao,\n\nI hope you are doing well. Two weeks ago, on 2 March, I applied for the Data Analyst internship at your company. I am writing to ask whether there is any update on my application.\n\nI am very interested in this role, as it matches my coursework in statistics and my project on sales data analysis. I would be happy to share any further information or attend an interview at your convenience.\n\nThank you for your time.\n\nKind regards,\nNikhil S.\nPhone: [your phone number]', checklist: ['My subject line names the role', 'I mentioned when I applied', 'I stayed polite and short', 'I ended with a closing and my contact details'] }
        ]
    }
];
