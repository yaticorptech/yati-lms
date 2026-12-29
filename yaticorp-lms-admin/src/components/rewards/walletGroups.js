/** Wallet rules catalogue (moved from Rewards → Reward rules to the Wallet recharge page, 2026-12-22). */
// Features paid for from the student's wallet balance. 0 = free. Charged on the
// server (rewards walletRuleService) when the feature is used, refused when the
// balance is short, and refunded if the feature then fails. Every entry is a
// real hook on the server: a rule is live while it is in the rulebook, and the
// optional ones are added with "Add wallet rule".
export const WALLET_GROUPS = [
    {
        title: 'Downloads and tools', rules: [
            ['download_resume', 'Download resume', 'Each download of the ATS resume PDF.'],
            ['upload_resume', 'Upload a resume', 'Each resume upload — on the profile or the Jobs page.'],
            ['download_bio', 'Download learning bio', 'Each download of the Learning Bio PDF.'],
            // 'start_global_quiz' is set on the Global Quiz page (Quiz rules), 2026-12-22.
            ['find_job', 'Find Job', 'Opening a job listing from Career Match or Hidden Opportunities; once per job.'],
            ['apply_part_time', 'Apply for a part-time job', 'Once per job applied for.'],
            ['build_roadmap', 'Build the first roadmap', 'Once, when Career Path onboarding builds the first roadmap.'],
            ['rebuild_roadmap', 'Rebuild roadmap', 'Each rebuild from Career Path settings.'],
            ['start_mock_interview', 'Start a mock interview', 'Each new AI mock interview.'],
            ['start_aptitude_test', 'Start an aptitude test', 'Each aptitude test set started under Interview Prep.'],
            ['find_scholarship', 'Find scholarships', 'Each "Find scholarships for me" search on the Grants page.'],
            ['generate_ideas', 'Get recommendations', 'Each "Get recommendations" in Career Path → My Progress → What to learn, when the student has no list yet.'],
            ['download_certificate', 'Download a certificate', 'Each certificate PDF, from the course or the profile.']
            // Not listed: "Download a competition certificate" (download_competition_certificate).
            // Competition certificates are free (asked 2026-10-27): no route charges it, so a
            // rule for it would never do anything (removed from the dropdown 2026-11-28).
        ]
    },
    {
        // Not listed: "Ask the AI mentor" (ask_mentor) and "Build a skill study
        // pack" (generate_study_material). The server can charge both, but the
        // student website has no mentor chat and no page shows the study-pack
        // panel, so a rule for them would never do anything (2026-10-10). Put
        // them back here when those screens exist.
        title: 'AI features', rules: [
            ['build_task_lesson', 'Build a task lesson', 'Each lesson built for a task — including "Different video" and switching language.'],
            ['add_extra_task', 'Add another task', 'Each extra task added to Today\'s Plan after the day\'s plan is done.'],
            ['regenerate_bio', 'Rewrite the learning bio', 'Each manual rewrite of the Learning Bio.']
        ]
    },
    {
        // Multilingo (the Linguistic section), 2026-11-28. Charged on the server's
        // linguistic routes; a check or test that fails is refunded.
        title: 'Multilingo', rules: [
            ['multilingo_placement', 'Take the placement test', 'Each placement test submitted.'],
            ['multilingo_roadmap', 'Build a language roadmap', 'Once per language course, when its roadmap (learning plan) is made.'],
            ['multilingo_daily', 'Daily challenge', "Once a day, when the day's vocabulary challenge is submitted."],
            ['multilingo_writing_check', 'Check a writing task', 'Each writing task sent for feedback in a lesson.'],
            ['multilingo_speaking_check', 'Check a speaking task', 'Each speaking task or talk sent in a lesson.'],
            ['multilingo_ielts_attempt', 'Start an IELTS mock test', 'Each new IELTS attempt.'],
            ['multilingo_ielts_marking', 'AI marking of IELTS Writing or Speaking', 'Each Writing or Speaking section sent to the AI examiner. Listening and Reading are free.'],
            ['multilingo_certificate', 'Download a language certificate', 'Each level certificate PDF.']
        ]
    }
];

