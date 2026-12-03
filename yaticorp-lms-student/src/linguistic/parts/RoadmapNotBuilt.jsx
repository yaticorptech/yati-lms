/**
 * The roadmap's price was declined (Rewards → Wallet rules → Multilingo, 2026-11-28): nothing was taken, and the
 * build is offered again — the roadmap is otherwise made by itself (Roadmap.jsx, PlanQuestion.jsx).
 */
import { Chunky, Mascot } from '../ui';

export default function RoadmapNotBuilt({ course = '', onBuild }) {
    return (
        <div className="lingo mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center" data-roadmap-not-built>
            <Mascot pose="wave-hi" className="h-28 w-28" />
            <p className="text-xl font-black">Your {course ? `${course} ` : ''}roadmap is not built yet</p>
            <p className="text-[15px] font-semibold text-[#777]">Nothing was taken from your wallet. Build it when you are ready.</p>
            <Chunky color="blue" onClick={onBuild} className="mt-1">Build my roadmap</Chunky>
        </div>
    );
}
