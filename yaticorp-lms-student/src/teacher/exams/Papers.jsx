/**
 * Question Paper Management (HOD → Exam management): every subject of every examination with its question
 * paper the subject teachers submitted (they upload it from their own Question Papers page): viewing it with a
 * preview and a history, and approving, returning or rejecting it.
 */
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    FileText, Clock3, CheckCircle2, RotateCcw, Download, Eye, Trash2, XCircle, History, Upload
} from 'lucide-react';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass } from '../kit';
import teacherApi from '../teacherSession';
import {
    Shell, DeptGate, Toolbar, Filter, Table, RowActions, IconBtn, Status, Drawer, F
} from './shared';
import { PaperForm as OwnPaperForm } from './Duties';
import { BASE, useDepartment, useHod, hodSend, statusLabel, fmtDate, fmtSize, subLabel, useExamList } from './examKit';

const PAPER_STATUSES = ['not_submitted', 'draft', 'submitted', 'under_review', 'approved', 'revision', 'rejected'];

// ── Review ──────────────────────────────────────────────────────────────────
const Review = ({ dept, id, onClose, onChanged }) => {
    const q = useHod(dept, `/papers/${id}`);
    const p = q.data?.paper;
    const [url, setUrl] = useState('');
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState({ ok: '', error: '' });
    const fileKey = p?.file ? `${p._id}:${p.file.name}:${p.updatedAt}` : '';
    useEffect(() => {
        if (!fileKey) return undefined;
        let live = true; let made = '';
        teacherApi.get(`${BASE}/papers/${id}/file`, { params: { departmentId: dept._id }, responseType: 'blob' })
            .then((r) => { if (!live) return; made = URL.createObjectURL(r.data); setUrl(made); })
            .catch(() => { if (live) setNote({ ok: '', error: 'The file could not be opened.' }); });
        return () => { live = false; if (made) URL.revokeObjectURL(made); };
    }, [fileKey, id, dept._id]);
    const act = async (action) => {
        if (['revision', 'rejected'].includes(action) && !comment.trim()) { setNote({ ok: '', error: 'Write your comments: what needs to change.' }); return; }
        if (action === 'rejected' && !window.confirm('Reject this question paper?')) return;
        setBusy(true); setNote({ ok: '', error: '' });
        try { const r = await hodSend(dept, 'post', `/papers/${id}/review`, { action, comment }); setComment(''); setNote({ ok: r.message, error: '' }); q.reload(); onChanged(); }
        catch (err) { setNote({ ok: '', error: err.message }); } finally { setBusy(false); }
    };
    const pdf = p?.file?.type === 'application/pdf';
    const reviewable = p && ['submitted', 'under_review'].includes(p.status);
    return (
        <Drawer wide title={p ? p.title : 'Question paper'} subtitle={p ? `${p.subject}${p.code ? ` (${p.code})` : ''} · ${p.exam}` : ''} onClose={onClose}
            footer={p && (
                <>
                    {p.status === 'submitted' && <button type="button" className={btn.secondary} disabled={busy} onClick={() => act('under_review')}><Clock3 size={15} /> Mark under review</button>}
                    {(reviewable || p.status === 'approved') && <button type="button" className={btn.secondary} disabled={busy} onClick={() => act('revision')}><RotateCcw size={15} /> Request revision</button>}
                    {reviewable && <button type="button" className={btn.danger} disabled={busy} onClick={() => act('rejected')}><XCircle size={15} /> Reject</button>}
                    {reviewable && <button type="button" className={btn.primary} disabled={busy} onClick={() => act('approved')}><CheckCircle2 size={15} /> Approve</button>}
                </>
            )}>
            {q.loading && !p ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : p && (
                <div className="space-y-4">
                    <ErrorNote>{note.error}</ErrorNote><OkNote>{note.ok}</OkNote>
                    <div className="grid gap-4 lg:grid-cols-[1fr_16rem]">
                        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                            {!p.file ? <div className="flex h-72 flex-col items-center justify-center gap-2 text-sm text-slate-500"><FileText size={28} className="text-slate-300" />No file uploaded yet.</div>
                                : !url ? <Loading label="Opening the paper…" />
                                    : pdf ? <iframe title="Question paper preview" src={url} className="h-[60vh] w-full bg-white" />
                                        : <div className="flex h-72 flex-col items-center justify-center gap-3 text-sm text-slate-600"><FileText size={28} className="text-slate-400" />A Word document can’t be previewed here.<a href={url} download={p.file.name} className={btn.secondary}><Download size={15} /> Download {p.file.name}</a></div>}
                        </div>
                        <dl className="space-y-2.5 text-sm">
                            {[['Status', <Status key="s" value={p.status} />], ['Examination', `${p.exam}${p.examType ? ` (${p.examType})` : ''}`], ['Academic year', p.academicYear || '—'], ['Semester', p.semester], ['Faculty', p.faculty || '—'], ['Total marks', p.totalMarks], ['Duration', `${p.duration} min`], ['Submitted', p.submittedAt ? fmtDate(p.submittedAt) : '—'], ['File', p.file ? `${p.file.name} · ${fmtSize(p.file.size)}` : '—']].map(([l, v]) => (
                                <div key={l}><dt className="text-xs text-slate-500">{l}</dt><dd className="font-medium text-slate-800 [overflow-wrap:anywhere]">{v}</dd></div>
                            ))}
                            {p.file && url && <a href={url} download={p.file.name} className={`${btn.ghost} -ml-2`}><Download size={14} /> Download</a>}
                        </dl>
                    </div>
                    {p.instructions && <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-xs text-slate-600">{p.instructions}</p>}
                    {(reviewable || p.status === 'approved') && (
                        <F label="Review comments" hint="Needed to request a revision or reject; sent with your decision."><textarea rows={3} className={inputClass} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder="e.g. Question 4 is outside the syllabus; balance the marks in Part B." /></F>
                    )}
                    <div>
                        <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900"><History size={15} /> Review history</h3>
                        {!p.history.length ? <p className="text-sm text-slate-500">Nothing yet.</p> : (
                            <ol className="relative space-y-3 border-l border-slate-200 pl-5">
                                {[...p.history].reverse().map((h, i) => (
                                    <li key={i} className="relative">
                                        <span className="absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 ring-1 ring-slate-200" />
                                        <div className="flex flex-wrap items-center gap-2"><Status value={h.status} /><span className="text-xs text-slate-500">{h.by} · {new Date(h.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span></div>
                                        {h.comment && <p className="mt-1 text-sm text-slate-700">{h.comment}</p>}
                                    </li>
                                ))}
                            </ol>
                        )}
                    </div>
                </div>
            )}
        </Drawer>
    );
};

// ── Papers tab ──────────────────────────────────────────────────────────────
const PapersTab = ({ dept }) => {
    const [params] = useSearchParams();
    const list = useExamList(dept);
    const meta = useHod(dept, '/meta');
    const [f, setF] = useState({ examId: params.get('examId') || '', semester: '', subjectId: '', facultyId: '', status: '' });
    const q = useHod(dept, '/papers', Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
    const [review, setReview] = useState(null);
    const [note, setNote] = useState({ ok: '', error: '' });
    // The head's own subjects (2026-12-23): their papers as a subject teacher, from My exam duties, so a row of
    // a subject they teach offers Upload, or says Uploaded.
    const [mine, setMine] = useState(new Map());
    const [upload, setUpload] = useState(null);
    const [picking, setPicking] = useState(false);
    const [mineTick, setMineTick] = useState(0);
    useEffect(() => {
        let live = true;
        teacherApi.get('/campus/exam-duties').then((r) => { if (live) setMine(new Map((r.data.papers || []).map((p) => [`${p.examId}:${p.subjectId}`, p]))); }).catch(() => {});
        return () => { live = false; };
    }, [mineTick]);
    const myPaper = (p) => mine.get(`${p.examId}:${p.subjectId}`);
    const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
    // An examination chosen: every subject of it, each with its paper's status (2026-12-23, the user). None
    // chosen: only what the subject teachers have submitted, to view and act on.
    const none = (p) => String(p._id).startsWith('none:');
    const rows = (q.data?.papers || []).filter((p) => f.examId || (!none(p) && !['not_submitted', 'draft'].includes(p.status)));
    const examName = f.examId ? list.exams.find((e) => e._id === f.examId)?.name : '';
    const subjects = (meta.data?.subjects || []).filter((x) => !f.semester || x.semester === Number(f.semester));
    const open = (p) => { if (!none(p)) setReview(p._id); else if (myPaper(p)?.status === 'not_submitted') setUpload(myPaper(p)); };
    const remove = async (p) => { if (!window.confirm(`Remove the question paper for ${p.subject}?`)) return; try { setNote({ ok: (await hodSend(dept, 'delete', `/papers/${p._id}`)).message, error: '' }); q.reload(); } catch (err) { setNote({ ok: '', error: err.message }); } };
    const columns = [
        { key: 's', label: 'Subject name', render: (p) => <span className="block min-w-[9rem]"><span className="block font-medium text-slate-900">{p.subject}</span>{p.title && <span className="block max-w-[16rem] truncate text-[11px] text-slate-400">{p.title}</span>}</span> },
        { key: 'c', label: 'Code', render: (p) => p.code || '—' },
        { key: 'e', label: 'Examination', render: (p) => <span className="whitespace-nowrap">{p.exam}</span> },
        { key: 'sem', label: 'Sem', align: 'center', render: (p) => p.semester },
        { key: 'f', label: 'Faculty name', render: (p) => p.faculty || <span className="text-slate-400">—</span> },
        { key: 'd', label: 'Submitted', render: (p) => <span className="whitespace-nowrap">{p.submittedAt ? fmtDate(p.submittedAt) : '—'}</span> },
        { key: 'm', label: 'Marks', align: 'center', render: (p) => p.totalMarks },
        { key: 'st', label: 'Status', render: (p) => <Status value={p.status} /> },
        { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (p) => (
            <RowActions>
                {myPaper(p) && (myPaper(p).status === 'not_submitted'
                    ? <button type="button" className={btn.secondary} onClick={(e) => { e.stopPropagation(); setUpload(myPaper(p)); }}><Upload size={14} /> Upload</button>
                    : <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700"><CheckCircle2 size={12} /> Uploaded</span>)}
                {!none(p) && <IconBtn label="View" onClick={() => setReview(p._id)}><Eye size={15} /></IconBtn>}
                {!none(p) && <IconBtn label="Delete" danger onClick={() => remove(p)}><Trash2 size={15} /></IconBtn>}
            </RowActions>
        ) }
    ];
    return (
        <div className="space-y-4">
            <Toolbar active={Object.values(f).some(Boolean)} onClear={() => setF({ examId: '', semester: '', subjectId: '', facultyId: '', status: '' })}>
                <Filter label="Examination" value={f.examId} onChange={set('examId')} className="sm:w-56"><option value="">All examinations</option>{list.exams.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}</Filter>
                <Filter label="Semester" value={f.semester} onChange={(v) => setF((x) => ({ ...x, semester: v, subjectId: '' }))} className="sm:w-36"><option value="">All semesters</option>{Array.from({ length: dept.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Filter>
                <Filter label="Subject" value={f.subjectId} onChange={set('subjectId')} className="sm:w-52"><option value="">All subjects</option>{subjects.map((x) => <option key={x._id} value={x._id}>{subLabel(x)}</option>)}</Filter>
                <Filter label="Faculty" value={f.facultyId} onChange={set('facultyId')} className="sm:w-44"><option value="">All faculty</option>{(meta.data?.teachers || []).map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</Filter>
                <Filter label="Status" value={f.status} onChange={set('status')} className="sm:w-44"><option value="">All statuses</option>{PAPER_STATUSES.map((x) => <option key={x} value={x}>{statusLabel(x)}</option>)}</Filter>
                <div className="flex gap-2 sm:ml-auto"><button type="button" className={btn.primary} onClick={() => setPicking(true)}><Upload size={15} /> Upload Question Paper</button></div>
            </Toolbar>
            <ErrorNote>{note.error}</ErrorNote><OkNote>{note.ok}</OkNote>
            {examName && <h2 className="text-base font-semibold text-slate-900">{examName} <span className="ml-1 text-xs font-normal text-slate-500">{rows.length} subject{rows.length === 1 ? '' : 's'}</span></h2>}
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : (
                <Table columns={columns} rows={rows} onRow={open} pageSize={12} minWidth="64rem"
                    empty={<Card className="p-6"><EmptyState icon={FileText} title="No question papers submitted" color="emerald">When a subject teacher uploads a question paper from their Question Papers page, it shows here to view and approve.</EmptyState></Card>} />
            )}
            {picking && (
                <Drawer title="Upload question paper" subtitle="The subjects you teach yourself. Choose one to upload its question paper." onClose={() => setPicking(false)}>
                    {(() => {
                        const open = [...mine.values()].filter((p) => !['approved', 'under_review', 'submitted'].includes(p.status));
                        if (!open.length) return <EmptyState icon={FileText} title="Nothing to upload" color="emerald">{mine.size ? 'Every paper of the subjects you teach is already uploaded.' : 'You are not the teacher of any subject in an examination yet.'}</EmptyState>;
                        return (
                            <ul className="space-y-2">
                                {open.map((p) => (
                                    <li key={`${p.examId}:${p.subjectId}`}>
                                        <button type="button" onClick={() => { setPicking(false); setUpload(p); }} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-emerald-300 hover:bg-emerald-50/40">
                                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Upload size={16} /></span>
                                            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{p.subject}{p.code ? ` (${p.code})` : ''}</span><span className="block truncate text-xs text-slate-500">{p.exam} · Sem {p.semester}</span></span>
                                            <Status value={p.status} />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        );
                    })()}
                </Drawer>
            )}
            {upload && <OwnPaperForm row={upload} onClose={() => setUpload(null)} onSaved={() => { setNote({ ok: 'Question paper uploaded.', error: '' }); setMineTick((t) => t + 1); q.reload(); }} />}
            {review && <Review dept={dept} id={review} onClose={() => setReview(null)} onChanged={q.reload} />}
        </div>
    );
};

export default function Papers() {
    const deptState = useDepartment();
    return (
        <DeptGate dept={deptState}>
            {(dept) => (
                <Shell dept={deptState}>
                    <PapersTab key={dept._id} dept={dept} />
                </Shell>
            )}
        </DeptGate>
    );
}
