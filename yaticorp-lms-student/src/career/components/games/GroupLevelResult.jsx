import { useEffect } from 'react';
import { RotateCcw, Star } from 'lucide-react';

const NEXT_MS = 1800;

/**
 * A level's verdict when the game is played in a room (./groupPlay.js), in place of the solo result: cleared — its
 * stars, then straight on to the room's next level; not cleared — the same level again, as often as the clock allows.
 */
export default function GroupLevelResult({ result, group }) {
  const { sync, stage, total, next, retry } = group;
  const passed = sync.status === 'ok' || sync.status === 'sending';
  const stars = typeof result?.stars === 'number' ? Math.max(0, Math.min(3, result.stars)) : 0;
  const last = stage + 1 >= total;
  useEffect(() => {
    if (sync.status !== 'ok') return undefined;
    const t = setTimeout(next, NEXT_MS);
    return () => clearTimeout(t);
  }, [sync.status, next]);
  return (
    <div className="flex min-h-[16rem] flex-col items-center justify-center gap-3 rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200" data-group-level-result={sync.status}>
      {passed ? (
        <>
          <p className="flex gap-1" aria-label={`${stars} of 3 stars`}>
            {[1, 2, 3].map((n) => <Star key={n} className={`h-10 w-10 ${n <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />)}
          </p>
          <p className="text-xl font-black text-[#1b2456]">{total === 1 ? 'Solved!' : `Level ${stage + 1} of ${total} cleared!`}</p>
          <p className="text-sm font-semibold text-slate-500">{sync.status === 'sending' ? 'Saving your score…' : last ? (total === 1 ? 'Your score is in.' : 'That was the last one.') : 'Next level coming up…'}</p>
        </>
      ) : (
        <>
          <p className="text-xl font-black text-[#1b2456]">{sync.status === 'error' ? 'That did not count' : 'Not this time'}</p>
          <p className="max-w-sm text-sm font-semibold text-slate-500">{sync.status === 'error' ? sync.error : 'Try it again — the same puzzle, and there is still time on the clock.'}</p>
          <button type="button" onClick={retry} className="fp-press inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-black text-white hover:bg-indigo-700">
            <RotateCcw className="h-4 w-4" /> Try again
          </button>
        </>
      )}
    </div>
  );
}
