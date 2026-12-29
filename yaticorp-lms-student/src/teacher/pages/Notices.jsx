/**
 * Announcements for every subject teacher (2026-12-22, the user: the same announcement page as the HOD's,
 * for other teachers too). The page is the HOD's (Department.jsx `Announcements`); here it writes to the
 * classes the teacher teaches. Server: /api/teacher/campus/notices (src/campus/orgAdmin.js).
 */
import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import Select from '../../components/Select';
import teacherApi, { messageOf } from '../teacherSession';
import { useTeacher } from '../useTeacher';
import { PageHeader, Card, EmptyState, Loading, ErrorNote } from '../ui';
import { selectClass } from '../kit';
import { Announcements } from './Department';

export default function Notices() {
    const { teacher } = useTeacher();
    const [info, setInfo] = useState({ loading: true, depts: [], error: '' });
    const [deptId, setDeptId] = useState('');
    useEffect(() => {
        let live = true;
        teacherApi.get('/campus/notices').then((r) => { if (live) setInfo({ loading: false, depts: r.data?.departments || [], error: '' }); })
            .catch((err) => { if (live) setInfo({ loading: false, depts: [], error: messageOf(err, 'Could not load your classes.') }); });
        return () => { live = false; };
    }, []);
    const dept = info.depts.find((d) => d._id === deptId) || info.depts[0];
    const role = teacher?.designation && teacher.designation !== 'HOD' ? teacher.designation : 'Faculty';
    return (
        <div className="space-y-5">
            <PageHeader icon={Megaphone} color="amber" title="Announcements" subtitle="Notices to the students of the classes you teach."
                actions={info.depts.length > 1 && <Select tone="emerald" value={dept?._id || ''} onChange={(e) => setDeptId(e.target.value)} className={`${selectClass} w-full sm:w-56`} aria-label="Department">{info.depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</Select>} />
            {info.loading ? <Loading label="Loading your classes…" /> : info.error ? <ErrorNote>{info.error}</ErrorNote> : !dept ? (
                <Card><EmptyState icon={Megaphone} title="No classes yet" color="amber">Once your department gives you a subject, you can post announcements to its students here.</EmptyState></Card>
            ) : <Announcements key={dept._id} dept={dept} base="/campus/notices" role={role} semesterList={dept.taughtSemesters} />}
        </div>
    );
}
