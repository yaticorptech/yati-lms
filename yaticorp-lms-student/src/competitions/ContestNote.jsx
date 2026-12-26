/** Who runs a competition, and that Apple and Google are not sponsors (store review, 2026-12-23; see storeSafe.js). */
import { ShieldCheck } from 'lucide-react';

export function ContestNote({ organizer }) {
    return (
        <p className="flex items-start gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-500 ring-1 ring-slate-100" data-contest-note>
            <ShieldCheck size={15} className="mt-px shrink-0 text-slate-400" aria-hidden="true" />
            <span>
                This competition is run by {organizer ? <>{organizer} with </> : null}YATICORP under the rules on this page. Winners are decided only by
                score and skill. Apple and Google are not sponsors of, and are not involved in, this competition or its
                rewards in any way.
            </span>
        </p>
    );
}
