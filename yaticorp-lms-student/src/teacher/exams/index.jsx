/**
 * Exam management in the HOD dashboard (2026-12-23): /teacher/exams/:part[/:id[/:mode]]. Examination Setup,
 * Exam Timetable, Question Paper Management, Internal Assessment & Assignments, Marks Entry & Verification,
 * Results & Grade Management, and My exam duties (every teacher's own).
 * Server: /api/teacher/campus/hod/exam-mgmt (campus/examManagement.js, campus/examResults.js) and
 * /api/teacher/campus/exam-duties (campus/examDuties.js).
 */
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Tabs } from './shared';
import Setup from './Setup';
import Timetable from './Timetable';
import Papers from './Papers';
import Assessments from './Assessments';
import Marks from './Marks';
import Results from './Results';
import Duties from './Duties';
import MyAssessments from './MyAssessments';

// Examinations (2026-12-24, the user): the setup list, the exam timetable and the question papers are three
// tabs of one page — one menu item — each still at its own address so existing links keep working.
const EXAM_TABS = [['setup', 'Exam Setup'], ['timetable', 'Exam Timetable'], ['papers', 'Question Papers']];
const Examinations = ({ part, children }) => {
    const navigate = useNavigate();
    return (
        <div className="space-y-5">
            <Tabs filled label="Examinations" value={part} onChange={(k) => navigate(`/teacher/exams/${k}`)} tabs={EXAM_TABS} />
            {children}
        </div>
    );
};

export default function ExamManagement() {
    const { part, id, mode } = useParams();
    // One examination's own page or its create/edit form stands alone, without the tabs.
    if (part === 'setup' && id) return <Setup key={`${id}:${mode || ''}`} id={id} mode={mode} />;
    if (part === 'setup') return <Examinations part={part}><Setup key=":" /></Examinations>;
    if (part === 'timetable') return <Examinations part={part}><Timetable /></Examinations>;
    if (part === 'papers') return <Examinations part={part}><Papers /></Examinations>;
    if (part === 'assessments') return <Assessments />;
    if (part === 'marks') return <Marks />;
    if (part === 'results') return <Results />;
    if (part === 'duties') return <Duties />;
    // A subject teacher's own question papers (2026-12-23): upload them here; the head reviews them in Question Papers.
    if (part === 'my-papers') return <Duties only="papers" />;
    if (part === 'my-assessments') return <MyAssessments />;
    return <Navigate to="/teacher/exams/setup" replace />;
}
