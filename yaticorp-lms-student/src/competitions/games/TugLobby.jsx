import { useState } from 'react';
import { Check, Copy, Link2, Loader2, LogOut, Play, Share2, Repeat, Lock, WifiOff, Crown, X } from 'lucide-react';
import { roomsApi, GROUP_GAMES } from '../api';
import { ShareSheet } from '../RoomLobby';
import { inviteLink } from '../inviteCard';
import { Crest, Face, Panel } from './tugParts';
import { NAVY, TEAM } from './tugTeams';

/**
 * Tug of War's lobby (2026-12-01, the user's brief): both teams side by side — each player's name, picture and ready
 * state, the seats still open — the room's code and invitation link, and the buttons to change team, be ready, leave
 * and (the room's maker) start. The match starts once both teams have a player and everyone is ready.
 *
 * `game` is the room as the server presents it: seats [{ name, ready, host, online }], teams (each seat's team),
 * teamNames, options { players, public }, code, you, host.
 */
export default function TugLobby({ game, onUpdate, onLeft }) {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [copied, setCopied] = useState('');
    // Invite friends opens the invitation card (2026-12-01, the user): the room's picture card with its code, and
    // WhatsApp, Instagram, Gmail, Save and Copy under it — the same one every other group room shares.
    const [sharing, setSharing] = useState(false);
    const teams = game.teams || game.seats.map((_, i) => i % 2);
    const names = game.teamNames || TEAM.map((t) => t.label);
    // A Quick Match table (2026-12-01): nothing to invite, ready or start — both teams fill by themselves and the
    // match begins when they are full. The same two teams are shown, with the seats still being filled.
    const quick = !!game.online;
    const perTeam = Math.ceil((Number(game.options?.players) || game.maxSeats || 2) / 2);
    const members = (k) => game.seats.map((s, i) => ({ ...s, i })).filter((s) => teams[s.i] === k);
    const mine = game.you != null ? teams[game.you] : null;
    const me = game.you != null ? game.seats[game.you] : null;
    const notReady = game.seats.filter((s) => !s.ready && !s.host);
    const away = game.seats.filter((s) => s.online === false);
    const empty = [0, 1].find((k) => members(k).length === 0);
    const canStart = game.host && empty == null && !notReady.length && !away.length;
    const why = empty != null ? `${names[empty]} needs at least one player — share the code.`
        : notReady.length ? `Waiting for ${notReady.map((s) => s.name).join(', ')} to be ready.`
            : away.length ? `${away.map((s) => s.name).join(', ')} lost connection.`
                : game.host ? 'Everyone is ready — start the match!' : 'Everyone is ready. Waiting for the host to start.';

    const run = (key, fn) => {
        setBusy(key); setError('');
        return fn().then((r) => { if (r?.game?.seats) onUpdate(r.game); return r; })
            .catch((e) => setError(e.message)).finally(() => setBusy(''));
    };
    const copy = async (what, text) => {
        try { await navigator.clipboard.writeText(text); }
        catch {
            const t = document.createElement('textarea');
            t.value = text; document.body.appendChild(t); t.select();
            try { document.execCommand('copy'); } catch { /* it is on screen to type */ }
            t.remove();
        }
        setCopied(what);
        setTimeout(() => setCopied(''), 1800);
    };
    const link = inviteLink(game.code);
    const leave = () => run('leave', () => roomsApi.leave(game.id)).then((r) => { if (r?.left) onLeft(); });

    const side = (k) => {
        const list = members(k);
        const open = Math.max(0, perTeam - list.length);
        const canSwitch = !quick && mine != null && mine !== k && open > 0;
        return (
            <Panel team={k} className="flex min-w-0 flex-1 flex-col p-3 sm:p-4" data-tug-lobby-team={k}>
                <div className="flex items-center gap-2.5">
                    <Crest team={k} className="h-12 w-12 sm:h-14 sm:w-14" />
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-black tracking-wide text-white uppercase sm:text-xl">{names[k]}</p>
                        <p className="text-xs font-bold" style={{ color: TEAM[k].tint }}>{list.length} of {perTeam} players · {open ? `${open} open` : 'full'}</p>
                    </div>
                    {mine === k && <span className="shrink-0 rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-amber-950">YOUR TEAM</span>}
                </div>
                <ul className="mt-3 flex-1 space-y-1.5">
                    {list.map((s) => (
                        <li key={s.i} className="flex items-center gap-2 rounded-xl bg-black/30 px-2 py-1.5 ring-1 ring-white/10">
                            <Face src={game.avatars?.[s.i]} name={s.name} team={k} className="h-8 w-8 text-xs" dim={s.online === false} />
                            <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{s.name}{game.you === s.i ? ' (you)' : ''}</span>
                            {s.host && <Crown className="h-4 w-4 shrink-0 text-amber-300" aria-label="Host" />}
                            {s.online === false ? <WifiOff className="h-4 w-4 shrink-0 text-rose-300" aria-label="Lost connection" />
                                : <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${quick || s.ready || s.host ? 'bg-emerald-400 text-emerald-950' : 'bg-white/15 text-white/70'}`}>{quick ? 'IN' : s.ready || s.host ? 'READY' : 'NOT READY'}</span>}
                            {game.host && !quick && game.you !== s.i && (
                                <button type="button" onClick={() => run(`remove-${s.i}`, () => roomsApi.remove(game.id, s.i))} disabled={!!busy} aria-label={`Remove ${s.name}`} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white/60 hover:bg-white/15 hover:text-white"><X className="h-3.5 w-3.5" /></button>
                            )}
                        </li>
                    ))}
                    {Array.from({ length: open }, (_, i) => (
                        <li key={`open-${i}`} className="flex items-center gap-2 rounded-xl border border-dashed border-white/20 px-2 py-1.5 text-sm font-semibold text-white/45">
                            {quick ? <><Loader2 className="ml-1.5 h-5 w-5 animate-spin text-white/50" /><span className="ml-1">Finding a player…</span></> : <><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-base">+</span>Open slot</>}
                        </li>
                    ))}
                </ul>
                {canSwitch && (
                    <button type="button" onClick={() => run('team', () => roomsApi.team(game.id, k))} disabled={!!busy} data-tug-switch={k}
                        className="mt-3 inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-black text-white ring-1 ring-white/25 hover:bg-white/20 disabled:opacity-50">
                        {busy === 'team' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Repeat className="h-4 w-4" />}Join {names[k]}
                    </button>
                )}
            </Panel>
        );
    };

    return (
        <section className="relative mx-auto max-w-4xl overflow-hidden rounded-[28px] p-3.5 text-white shadow-[0_40px_80px_-30px_rgba(0,0,0,.8)] ring-1 ring-white/10 sm:p-6" style={{ background: NAVY }} data-tug-lobby>
            {/* Phones (2026-12-19, the user): the label and Cancel share the first line, the heading and its note get the full width. */}
            <div className="relative flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-black tracking-[0.14em] text-amber-300 uppercase max-sm:pr-28 max-sm:leading-8 sm:tracking-[0.25em]">Tug of War · {quick ? 'Quick Match' : 'Lobby'}</p>
                    <h2 className="text-[1.35rem] leading-tight font-black max-sm:mt-1 sm:text-3xl">{names[0]} <span className="text-white/40">vs</span> {names[1]}</h2>
                    <p className="mt-1 flex items-start gap-1.5 text-xs leading-snug font-bold text-white/60 [&>svg]:mt-0.5 [&>svg]:shrink-0">
                        {quick ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /><span>Finding players — the match starts by itself when both teams are full · {perTeam} a team</span></> : <><Lock className="h-3.5 w-3.5" /><span>Friends join with the room code or the invitation link · {perTeam} a team</span></>}
                    </p>
                </div>
                <button type="button" onClick={leave} disabled={!!busy} data-tug-leave className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3.5 text-sm font-bold ring-1 ring-white/20 hover:bg-white/20 disabled:opacity-50 max-sm:absolute max-sm:top-0 max-sm:right-0 max-sm:min-h-8 max-sm:rounded-lg max-sm:px-2.5 max-sm:text-xs">
                    {busy === 'leave' ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}{quick ? 'Cancel' : 'Leave room'}
                </button>
            </div>

            {/* Invite: the code and the link. */}
            {!quick && <Panel className="mt-4 flex flex-wrap items-center gap-3 p-3 sm:p-4" data-tug-invite>
                <div className="min-w-0">
                    <p className="text-[10px] font-black tracking-[0.2em] text-sky-300 uppercase">Room code</p>
                    <p className="font-mono text-3xl leading-none font-black tracking-[0.25em] text-white sm:text-4xl">{game.code}</p>
                </div>
                <div className="ml-auto flex flex-wrap gap-2">
                    <button type="button" onClick={() => copy('code', game.code)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-bold ring-1 ring-white/20 hover:bg-white/20">{copied === 'code' ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}{copied === 'code' ? 'Copied' : 'Copy code'}</button>
                    <button type="button" onClick={() => copy('link', link)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-sm font-bold ring-1 ring-white/20 hover:bg-white/20">{copied === 'link' ? <Check className="h-4 w-4 text-emerald-300" /> : <Link2 className="h-4 w-4" />}{copied === 'link' ? 'Copied' : 'Copy link'}</button>
                    <button type="button" onClick={() => setSharing(true)} data-tug-invite-friends className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-gradient-to-b from-sky-400 to-blue-600 px-3.5 text-sm font-black shadow-[0_4px_0_#1e3a8a] active:translate-y-0.5"><Share2 className="h-4 w-4" />Invite friends</button>
                </div>
            </Panel>}

            {/* The two teams. */}
            <div className="mt-4 flex flex-col items-stretch gap-3 sm:flex-row sm:gap-4">
                {side(0)}
                <span className="flex shrink-0 items-center justify-center self-center text-2xl font-black text-amber-300 italic [text-shadow:0_3px_0_rgba(0,0,0,.5)]">VS</span>
                {side(1)}
            </div>

            {/* Ready, and start. */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
                <p className="min-w-0 flex-1 basis-56 text-sm font-semibold text-white/75" role="status">{quick ? `${game.seats.length} of ${perTeam * 2} players in — get ready to pull!` : why}</p>
                {me && !quick && !game.host && (
                    <button type="button" onClick={() => run('ready', () => roomsApi.ready(game.id, !me.ready))} disabled={!!busy} data-tug-ready
                        className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-6 text-base font-black shadow-[0_5px_0_rgba(0,0,0,.4)] active:translate-y-0.5 disabled:opacity-50 ${me.ready ? 'bg-white/15 text-white ring-1 ring-white/30' : 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950'}`}>
                        {busy === 'ready' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />}{me.ready ? 'Ready — tap to undo' : 'I am ready'}
                    </button>
                )}
                {game.host && !quick && (
                    <button type="button" onClick={() => run('start', () => roomsApi.start(game.id))} disabled={!canStart || !!busy} data-tug-start
                        className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-7 text-base font-black text-amber-950 shadow-[0_5px_0_#92400e] active:translate-y-0.5 disabled:opacity-40">
                        {busy === 'start' ? <Loader2 className="h-5 w-5 animate-spin" /> : <Play className="h-5 w-5 fill-current" />}Start match
                    </button>
                )}
            </div>
            {error && <p role="alert" className="mt-3 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white">{error}</p>}
            {sharing && <ShareSheet game={game} info={GROUP_GAMES.tugofwar || {}} sizeText={`${perTeam} vs ${perTeam} · 2 teams`} onClose={() => setSharing(false)} />}
        </section>
    );
}
