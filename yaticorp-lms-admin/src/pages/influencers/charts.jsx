/**
 * The Influencers dashboard's charts (2026-12-16), drawn by hand: no chart library in this panel.
 * One y-axis each, thin marks, a hover read-out on every mark, and a hidden table for screen readers.
 * SERIES is a fixed order of hues that stay apart for colour-blind readers; a series keeps its colour wherever it appears.
 */
import React, { useEffect, useRef, useState } from 'react';

export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];
export const BRAND = '#4f46e5';

const useWidth = () => {
    const ref = useRef(null);
    const [w, setW] = useState(0);
    useEffect(() => {
        if (!ref.current) return undefined;
        const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
        ro.observe(ref.current);
        return () => ro.disconnect();
    }, []);
    return [ref, w];
};

const Tip = ({ left, children }) => (
    <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] leading-snug whitespace-nowrap text-white shadow-lg" style={{ left: `clamp(84px, ${left}, calc(100% - 84px))` }}>{children}</div>
);
const HiddenTable = ({ caption, head, rows }) => (
    <table className="sr-only"><caption>{caption}</caption><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>
);
export const Legend = ({ items }) => (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600">
        {items.map((s) => <li key={s.label} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}{s.total != null && <b className="tabular-nums text-slate-900">{s.total}</b>}</li>)}
    </ul>
);
const niceMax = (m) => {
    if (m <= 4) return 4;
    const p = 10 ** Math.floor(Math.log10(m));
    return [1, 2, 4, 5, 10].map((k) => k * p).find((v) => v >= m);
};

/** One measure over time as a line on a soft fill, from zero. Move over it for the day's value. */
export function TrendArea({ data, value, label, format = (n) => n.toLocaleString(), tick, height = 168, color = BRAND, caption }) {
    const [ref, w] = useWidth();
    const [at, setAt] = useState(null);
    const top = 14, bottom = 22, h = height - top - bottom;
    const max = niceMax(Math.max(1, ...data.map((d) => d[value])));
    const x = (i) => (data.length > 1 ? (i / (data.length - 1)) * w : w / 2);
    const y = (v) => top + h - (v / max) * h;
    const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d[value]).toFixed(1)}`).join('');
    const move = (e) => {
        const box = e.currentTarget.getBoundingClientRect();
        setAt(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - box.left) / Math.max(1, box.width)) * (data.length - 1)))));
    };
    const id = `fill-${value}`;
    return (
        <div ref={ref} className="relative" style={{ height }} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
            {w > 0 && (
                <svg width={w} height={height} role="img" aria-label={caption} className="absolute top-0 left-0 block overflow-visible">
                    <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity="0.16" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
                    {[0, 0.5, 1].map((f) => (
                        <g key={f}>
                            <line x1="0" x2={w} y1={y(max * f)} y2={y(max * f)} stroke="#e2e8f0" strokeDasharray={f ? '3 4' : undefined} />
                            <text x={w} y={y(max * f) - 4} textAnchor="end" className="fill-slate-400 text-[10px] tabular-nums">{format(max * f)}</text>
                        </g>
                    ))}
                    <path d={`${line}L${x(data.length - 1)},${top + h}L${x(0)},${top + h}Z`} fill={`url(#${id})`} />
                    <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                    {data.length === 1 && <circle cx={x(0)} cy={y(data[0][value])} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />}
                    {at != null && (
                        <g>
                            <line x1={x(at)} x2={x(at)} y1={top} y2={top + h} stroke="#94a3b8" strokeWidth="1" />
                            <circle cx={x(at)} cy={y(data[at][value])} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
                        </g>
                    )}
                    {[0, Math.floor((data.length - 1) / 2), data.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i, n, a) => (
                        <text key={i} x={x(i)} y={height - 5} textAnchor={a.length === 1 ? 'middle' : n === 0 ? 'start' : n === a.length - 1 ? 'end' : 'middle'} className="fill-slate-400 text-[10px]">{tick(data[i])}</text>
                    ))}
                </svg>
            )}
            {at != null && <Tip left={`${x(at)}px`}><span className="text-slate-300">{tick(data[at])}</span> · <b className="tabular-nums">{format(data[at][value])}</b> {label}</Tip>}
            <HiddenTable caption={caption} head={['Day', label]} rows={data.map((d) => [tick(d), format(d[value])])} />
        </div>
    );
}

/**
 * Bars over time. `series`: [{ key, label, color }]. Stacked, each bar is one period split by series;
 * side by side (`grouped`), each period shows its series next to each other. Move over a period for its numbers.
 */
export function Bars({ data, series, tick, format = (n) => n.toLocaleString(), height = 176, grouped = false, caption }) {
    const [at, setAt] = useState(null);
    const total = (d) => series.reduce((n, s) => n + (d[s.key] || 0), 0);
    const max = niceMax(Math.max(1, ...data.map((d) => (grouped ? Math.max(...series.map((s) => d[s.key] || 0)) : total(d)))));
    const labels = data.length <= 8 ? data.map((_, i) => i) : [0, Math.floor((data.length - 1) / 2), data.length - 1];
    return (
        <div className="relative" onPointerLeave={() => setAt(null)}>
            <div className="relative" style={{ height }}>
                {[0.5, 1].map((f) => <span key={f} className="absolute inset-x-0 border-t border-dashed border-slate-200" style={{ bottom: `${f * 100}%` }}><span className="absolute right-0 -top-3.5 text-[10px] tabular-nums text-slate-400">{format(max * f)}</span></span>)}
                <div className="absolute inset-0 flex items-end border-b border-slate-200" role="img" aria-label={caption}>
                    {data.map((d, i) => (
                        <div key={i} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} className={`flex h-full min-w-0 flex-1 items-end justify-center px-[1px] sm:px-0.5 ${at === i ? 'bg-slate-100/80' : ''}`}>
                            {grouped ? (
                                <div className="flex h-full w-full max-w-[44px] items-end justify-center gap-[2px]">
                                    {series.map((s) => <span key={s.key} className="w-full rounded-t-[4px]" style={{ height: `${((d[s.key] || 0) / max) * 100}%`, minHeight: d[s.key] ? 2 : 0, background: s.color }} />)}
                                </div>
                            ) : (
                                <div className="flex w-full max-w-[18px] flex-col-reverse gap-[2px]" style={{ height: `${(total(d) / max) * 100}%` }}>
                                    {series.filter((s) => d[s.key]).map((s, n, a) => <span key={s.key} className={n === a.length - 1 ? 'rounded-t-[4px]' : ''} style={{ flexGrow: d[s.key], flexBasis: 0, minHeight: 2, background: s.color }} />)}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            </div>
            <div className="relative mt-1.5 h-4 text-[10px] text-slate-400">
                {labels.map((i, n) => {
                    const pos = ((i + 0.5) / data.length) * 100;
                    const edge = data.length > 8 ? (n === 0 ? 'left-0' : n === labels.length - 1 ? 'right-0' : '') : '';
                    return <span key={i} className={`absolute whitespace-nowrap ${edge}`} style={edge ? undefined : { left: `${pos}%`, transform: 'translateX(-50%)' }}>{tick(data[i])}</span>;
                })}
            </div>
            {at != null && (
                <Tip left={`${((at + 0.5) / data.length) * 100}%`}>
                    <span className="block font-semibold">{tick(data[at], true)}</span>
                    {series.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.label} <b className="ml-auto pl-3 tabular-nums">{format(data[at][s.key] || 0)}</b></span>)}
                </Tip>
            )}
            <HiddenTable caption={caption} head={['Period', ...series.map((s) => s.label)]} rows={data.map((d) => [tick(d, true), ...series.map((s) => format(d[s.key] || 0))])} />
        </div>
    );
}

/** Parts of one amount as a single bar. `parts`: [{ label, value, className }]. */
export function SplitBar({ parts, caption }) {
    const total = parts.reduce((n, p) => n + p.value, 0);
    return (
        <div className="flex h-3 gap-[2px] overflow-hidden rounded-full bg-slate-100" role="img" aria-label={caption}>
            {total > 0 && parts.filter((p) => p.value > 0).map((p) => <span key={p.label} title={`${p.label}: ${Math.round((p.value / total) * 100)}%`} className={p.className} style={{ flexGrow: p.value, flexBasis: 0, minWidth: 4 }} />)}
        </div>
    );
}
