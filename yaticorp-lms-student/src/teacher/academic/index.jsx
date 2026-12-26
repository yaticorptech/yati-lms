/**
 * Academic management (2026-12-23): /teacher/academic/:part. The head's Students, Teachers / Faculty, Subjects
 * and Substitutions; every teacher's My Syllabus, My Leave and My Substitutions. The class timetable stays the
 * department's own page (/teacher/department/timetable), unchanged.
 */
import { Navigate, useParams } from 'react-router-dom';
import Students from './Students';
import Faculty from './Faculty';
import Subjects from './Subjects';
import Substitutions from './Substitutions';
import { MySyllabus, MyLeave, MySubstitutions } from './Mine';

export default function Academic() {
    const { part } = useParams();
    if (part === 'students') return <Students />;
    if (part === 'faculty') return <Faculty />;
    if (part === 'subjects') return <Subjects />;
    if (part === 'syllabus') return <Subjects key="s" view="syllabus" />;
    if (part === 'substitutions') return <Substitutions />;
    if (part === 'my-syllabus') return <MySyllabus />;
    if (part === 'my-leave') return <MyLeave />;
    if (part === 'my-substitutions') return <MySubstitutions />;
    return <Navigate to="/teacher/academic/students" replace />;
}
