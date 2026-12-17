/**
 * Word Wheel Trek's backdrops (2026-12-11, the user: "India's sculptures, palaces, tourist places"): one landmark a
 * chapter, drawn here — sky, sun, haze, the monument, and water or ground in front of it.
 *
 * A real photograph can take a drawing's place: put it at public/games/wheel/<key>.jpg (tall, about 9:16, the monument
 * in the middle of the picture) and add the key to PHOTOS below.
 */
const PHOTOS = new Set([]);

const G = 470; // the ground line, in the 400 × 700 drawing

/* ---- small parts, all standing on y = 0 and growing upwards (negative y) ---- */
const Onion = ({ cx, y, r, fill, shade, tip = '#d4a017' }) => (
  <g>
    <path d={`M${cx - r * 0.72} ${y} C${cx - r * 1.25} ${y - r * 0.7} ${cx - r * 0.75} ${y - r * 1.45} ${cx} ${y - r * 1.75} C${cx + r * 0.75} ${y - r * 1.45} ${cx + r * 1.25} ${y - r * 0.7} ${cx + r * 0.72} ${y} Z`} fill={fill} />
    <path d={`M${cx} ${y} C${cx + r * 0.5} ${y - r * 0.6} ${cx + r * 0.45} ${y - r * 1.4} ${cx} ${y - r * 1.75} C${cx + r * 0.75} ${y - r * 1.45} ${cx + r * 1.25} ${y - r * 0.7} ${cx + r * 0.72} ${y} Z`} fill={shade} opacity="0.55" />
    <path d={`M${cx} ${y - r * 1.75} V${y - r * 2.25}`} stroke={tip} strokeWidth={Math.max(1.2, r * 0.09)} strokeLinecap="round" />
    <circle cx={cx} cy={y - r * 2.02} r={Math.max(1.2, r * 0.1)} fill={tip} />
  </g>
);
const Arch = ({ x, y, w, h, fill }) => <path d={`M${x} ${y} V${y - h + w / 2} Q${x} ${y - h} ${x + w / 2} ${y - h - w * 0.12} Q${x + w} ${y - h} ${x + w} ${y - h + w / 2} V${y} Z`} fill={fill} />;
const Chhatri = ({ cx, y, w, fill, shade, tip }) => (
  <g>
    <rect x={cx - w / 2} y={y - w * 0.55} width={w} height={w * 0.55} fill={fill} />
    {[-0.3, 0, 0.3].map((k) => <rect key={k} x={cx + w * k - w * 0.09} y={y - w * 0.5} width={w * 0.18} height={w * 0.5} fill={shade} opacity="0.45" />)}
    <Onion cx={cx} y={y - w * 0.55} r={w * 0.5} fill={fill} shade={shade} tip={tip} />
  </g>
);

/* ---- the landmarks ---- */
function TajMahal() {
  const m = '#fbf7f0'; const s = '#d9cdbd';
  const minaret = (x, h) => (
    <g key={x}>
      <path d={`M${x - 6} 0 L${x - 4.5} ${-h} H${x + 4.5} L${x + 6} 0 Z`} fill={m} />
      <path d={`M${x} 0 V${-h} H${x + 4.5} L${x + 6} 0 Z`} fill={s} opacity="0.5" />
      {[0.35, 0.68].map((k) => <rect key={k} x={x - 7.5} y={-h * k - 2} width="15" height="3.4" rx="1.2" fill={s} />)}
      <Chhatri cx={x} y={-h} w={11} fill={m} shade={s} />
    </g>
  );
  return (
    <g>
      <rect x="52" y="-22" width="296" height="22" fill={m} /><rect x="52" y="-6" width="296" height="6" fill={s} opacity="0.6" />
      {[70, 330].map((x) => minaret(x, 150))}
      <path d="M128 -22 V-118 L140 -128 H260 L272 -118 V-22 Z" fill={m} />
      <path d="M200 -22 V-128 H260 L272 -118 V-22 Z" fill={s} opacity="0.35" />
      <Arch x={176} y={-22} w={48} h={78} fill="#b9ab99" /><Arch x={182} y={-22} w={36} h={64} fill="#8d7f70" />
      {[[136, -22], [136, -72], [244, -22], [244, -72]].map(([x, y], i) => <Arch key={i} x={x} y={y} w={22} h={34} fill="#b9ab99" />)}
      <rect x="170" y="-146" width="60" height="20" fill={m} /><rect x="200" y="-146" width="30" height="20" fill={s} opacity="0.4" />
      <Onion cx={200} y={-146} r={40} fill={m} shade={s} />
      {[146, 254].map((x) => <Chhatri key={x} cx={x} y={-128} w={24} fill={m} shade={s} />)}
    </g>
  );
}

function HawaMahal() {
  const p = '#e58a6c'; const d = '#b95b45'; const l = '#f6c1a8';
  const tiers = [[9, 0], [9, -34], [7, -68], [5, -102], [3, -134]];
  return (
    <g>
      {tiers.map(([n, y], t) => {
        const w = 26; const x0 = 200 - (n * w) / 2;
        return (
          <g key={t}>
            <rect x={x0 - 3} y={y - 34} width={n * w + 6} height="34" fill={p} />
            <rect x={x0 - 3} y={y - 4} width={n * w + 6} height="4" fill={d} opacity="0.7" />
            {Array.from({ length: n }, (_, i) => (
              <g key={i}>
                <path d={`M${x0 + i * w + 2} ${y - 22} Q${x0 + i * w + w / 2} ${y - 44} ${x0 + i * w + w - 2} ${y - 22} Z`} fill={l} />
                <Arch x={x0 + i * w + 7} y={y - 5} w={12} h={13} fill={d} />
                <rect x={x0 + i * w + 11.5} y={y - 14} width="3" height="6" fill="#5b2a22" opacity="0.7" />
              </g>
            ))}
          </g>
        );
      })}
      <path d="M161 -168 Q200 -206 239 -168 Z" fill={p} /><path d="M200 -187 V-204" stroke="#d4a017" strokeWidth="2.4" strokeLinecap="round" />
      {[[83, -34], [317, -34], [109, -68], [291, -68], [135, -102], [265, -102]].map(([x, y], i) => <path key={i} d={`M${x} ${y} V${y - 12}`} stroke="#d4a017" strokeWidth="1.6" strokeLinecap="round" />)}
    </g>
  );
}

function GatewayOfIndia() {
  const b = '#d9b77c'; const s = '#a9844d'; const k = '#5e4526';
  const turret = (x) => (
    <g key={x}>
      <rect x={x - 9} y="-150" width="18" height="150" fill={b} /><rect x={x} y="-150" width="9" height="150" fill={s} opacity="0.4" />
      {[-40, -85, -128].map((y) => <rect key={y} x={x - 11} y={y} width="22" height="3.5" fill={s} />)}
      <Onion cx={x} y={-150} r={9} fill={b} shade={s} tip={k} />
    </g>
  );
  return (
    <g>
      <rect x="70" y="-86" width="260" height="86" fill={b} /><rect x="70" y="-92" width="260" height="8" fill={s} />
      {[86, 292].map((x) => <Arch key={x} x={x} y={0} w={24} h={52} fill={k} />)}
      {[82, 104, 286, 308].map((x) => <rect key={x} x={x} y="-80" width="10" height="14" fill={s} opacity="0.7" />)}
      <rect x="140" y="-132" width="120" height="132" fill={b} /><rect x="200" y="-132" width="60" height="132" fill={s} opacity="0.25" />
      <rect x="134" y="-140" width="132" height="10" fill={s} />
      <Arch x={166} y={0} w={68} h={84} fill={k} /><Arch x={174} y={0} w={52} h={70} fill="#f6d9a6" />
      {[146, 246].map((x) => <rect key={x} x={x} y="-122" width="8" height="26" fill={s} opacity="0.7" />)}
      {[132, 156, 244, 268].map((x) => turret(x))}
      <rect x="176" y="-160" width="48" height="22" fill={b} /><Onion cx={200} y={-160} r={17} fill={b} shade={s} tip={k} />
    </g>
  );
}

function QutubMinar() {
  const r = '#c9744a'; const d = '#93482d'; const c = '#edd9b8';
  const storeys = [[26, 0, 21, -82], [21, -86, 17, -142], [17, -146, 13.5, -188], [13.5, -192, 11, -220], [11, -224, 9, -244]];
  return (
    <g>
      {/* the ruined arches beside it */}
      <rect x="60" y="-46" width="96" height="46" fill={d} opacity="0.85" />
      {[66, 98, 130].map((x) => <Arch key={x} x={x} y={0} w={20} h={30} fill="#3d1f15" />)}
      <path d="M60 -46 L70 -58 L84 -48 L100 -62 L118 -50 L132 -60 L156 -46 Z" fill={d} opacity="0.85" />
      <rect x="262" y="-34" width="70" height="34" fill={d} opacity="0.8" /><Arch x={284} y={0} w={26} h={22} fill="#3d1f15" />
      <g transform="translate(206 0)">
        {storeys.map(([w0, y0, w1, y1], i) => (
          <g key={i}>
            <path d={`M${-w0} ${y0} L${-w1} ${y1} H${w1} L${w0} ${y0} Z`} fill={i === 3 ? c : r} />
            <path d={`M0 ${y0} V${y1} H${w1} L${w0} ${y0} Z`} fill={d} opacity="0.35" />
            {[-0.66, -0.33, 0, 0.33, 0.66].map((k) => <path key={k} d={`M${w0 * k} ${y0} L${w1 * k} ${y1}`} stroke={d} strokeWidth="1" opacity="0.5" />)}
            <rect x={-w1 - 4} y={y1 - 5} width={(w1 + 4) * 2} height="5" rx="1.5" fill={c} />
            <rect x={-w0} y={y0 - (y0 - y1) * 0.5 - 2} width={w0 * 2 - (w0 - w1)} height="3" fill={c} opacity="0.75" transform={`translate(${(w0 - w1) / 2} 0)`} />
          </g>
        ))}
        <path d="M-8 -249 Q0 -262 8 -249 Z" fill={r} />
      </g>
    </g>
  );
}

function Charminar() {
  const b = '#e9d5ae'; const s = '#b79a68'; const k = '#4d3b22';
  const minaret = (x) => (
    <g key={x}>
      <rect x={x - 10} y="-196" width="20" height="196" fill={b} /><rect x={x} y="-196" width="10" height="196" fill={s} opacity="0.4" />
      {[-112, -150, -182].map((y) => <rect key={y} x={x - 14} y={y} width="28" height="6" rx="2" fill={s} />)}
      {[-112, -150].map((y) => Array.from({ length: 4 }, (_, i) => <rect key={`${y}${i}`} x={x - 12 + i * 7} y={y - 8} width="3" height="8" fill={b} />))}
      <Onion cx={x} y={-196} r={11} fill={b} shade={s} />
    </g>
  );
  return (
    <g>
      <rect x="112" y="-112" width="176" height="112" fill={b} /><rect x="200" y="-112" width="88" height="112" fill={s} opacity="0.22" />
      <Arch x={160} y={0} w={80} h={72} fill={k} /><Arch x={168} y={0} w={64} h={60} fill="#f3c98a" />
      <rect x="106" y="-120" width="188" height="10" fill={s} />
      {Array.from({ length: 9 }, (_, i) => <Arch key={i} x={124 + i * 17.5} y={-122} w={11} h={16} fill={k} />)}
      <rect x="112" y="-156" width="176" height="14" fill={b} />
      {Array.from({ length: 11 }, (_, i) => <Arch key={i} x={120 + i * 15} y={-144} w={8} h={8} fill={s} />)}
      <circle cx="200" cy="-96" r="9" fill="#fffaf0" stroke={k} strokeWidth="1.6" /><path d="M200 -96 V-102 M200 -96 H204" stroke={k} strokeWidth="1.4" strokeLinecap="round" />
      {[104, 296].map((x) => minaret(x))}
    </g>
  );
}

function GoldenTemple() {
  const g = '#f2b632'; const d = '#b97d12'; const w = '#fdf6e3';
  return (
    <g>
      {/* the causeway and the white lower storey */}
      <rect x="0" y="-9" width="130" height="9" fill={w} />{Array.from({ length: 9 }, (_, i) => <rect key={i} x={6 + i * 14} y="-22" width="2.5" height="14" fill={g} />)}
      <rect x="0" y="-24" width="130" height="3" fill={g} />
      <rect x="126" y="-52" width="170" height="52" fill={w} />
      {Array.from({ length: 7 }, (_, i) => <Arch key={i} x={134 + i * 23} y={0} w={15} h={30} fill="#c9b78f" />)}
      <rect x="120" y="-58" width="182" height="8" fill={g} />
      <rect x="132" y="-112" width="158" height="54" fill={g} /><rect x="211" y="-112" width="79" height="54" fill={d} opacity="0.3" />
      {Array.from({ length: 6 }, (_, i) => <Arch key={i} x={142 + i * 24} y={-62} w={14} h={28} fill={d} />)}
      <rect x="126" y="-118" width="170" height="8" fill="#ffd96a" />
      {Array.from({ length: 12 }, (_, i) => <Onion key={i} cx={134 + i * 14} y={-118} r={3.6} fill={g} shade={d} />)}
      <rect x="176" y="-140" width="70" height="24" fill={g} />
      <path d="M170 -140 Q211 -198 252 -140 Z" fill={g} /><path d="M211 -169 Q240 -165 252 -140 H211 Z" fill={d} opacity="0.35" />
      <path d="M211 -169 V-190" stroke="#ffd96a" strokeWidth="3" strokeLinecap="round" /><circle cx="211" cy="-192" r="3" fill="#ffd96a" />
      {[138, 284].map((x) => <Chhatri key={x} cx={x} y={-118} w={20} fill={g} shade={d} tip="#ffd96a" />)}
    </g>
  );
}

function MeenakshiTemple() {
  const hues = ['#e36b5c', '#4fa3a5', '#f0b548', '#6a8fd8', '#e98aa6', '#74b56a'];
  const tiers = 9;
  return (
    <g>
      <rect x="92" y="-40" width="216" height="40" fill="#d8c3a0" /><Arch x={186} y={0} w={28} h={30} fill="#4a3524" />
      {[110, 140, 246, 276].map((x) => <rect key={x} x={x} y="-34" width="8" height="34" fill="#b79a72" />)}
      {Array.from({ length: tiers }, (_, t) => {
        const y = -40 - t * 21; const half = 92 - t * 7.2; const n = Math.max(3, 11 - t);
        return (
          <g key={t}>
            <path d={`M${200 - half} ${y} L${200 - half + 5} ${y - 21} H${200 + half - 5} L${200 + half} ${y} Z`} fill={hues[t % hues.length]} />
            <rect x={200 - half} y={y - 3} width={half * 2} height="3" fill="#fff5d6" opacity="0.8" />
            {Array.from({ length: n }, (_, i) => {
              const x = 200 - half + 8 + (i * (half * 2 - 16)) / (n - 1);
              return <g key={i}><rect x={x - 2.6} y={y - 16} width="5.2" height="12" rx="2.4" fill={hues[(t + i + 2) % hues.length]} /><circle cx={x} cy={y - 17.5} r="2.2" fill="#fff5d6" /></g>;
            })}
          </g>
        );
      })}
      <path d="M170 -229 Q200 -262 230 -229 Z" fill="#f0b548" /><rect x="166" y="-232" width="68" height="5" rx="2" fill="#b97d12" />
      {[178, 189, 200, 211, 222].map((x) => <path key={x} d={`M${x} -246 V-258`} stroke="#d4a017" strokeWidth="2" strokeLinecap="round" />)}
    </g>
  );
}

function MysorePalace() {
  const w = '#f3e6cf'; const s = '#c7ad86'; const r = '#c2413a'; const g = '#f2b632';
  const tower = (x, h, big) => (
    <g key={x}>
      <rect x={x - (big ? 16 : 11)} y={-h} width={big ? 32 : 22} height={h} fill={w} />
      <rect x={x} y={-h} width={big ? 16 : 11} height={h} fill={s} opacity="0.3" />
      {[0.45, 0.8].map((k) => <Arch key={k} x={x - (big ? 6 : 4)} y={-h * k} w={big ? 12 : 8} h={big ? 20 : 14} fill="#6b4a2b" />)}
      <rect x={x - (big ? 19 : 13)} y={-h - 4} width={big ? 38 : 26} height="5" fill={s} />
      <Onion cx={x} y={-h - 4} r={big ? 19 : 12} fill={big ? g : r} shade={big ? '#b97d12' : '#8f2a25'} />
    </g>
  );
  return (
    <g>
      <rect x="30" y="-74" width="340" height="74" fill={w} /><rect x="30" y="-80" width="340" height="7" fill={s} />
      {Array.from({ length: 13 }, (_, i) => <Arch key={i} x={40 + i * 25} y={0} w={16} h={26} fill="#6b4a2b" />)}
      {Array.from({ length: 13 }, (_, i) => <Arch key={i} x={41 + i * 25} y={-40} w={14} h={18} fill="#8a6a45" />)}
      {[48, 112, 288, 352].map((x) => tower(x, 104, false))}
      <rect x="162" y="-96" width="76" height="96" fill={w} /><Arch x={182} y={0} w={36} h={44} fill="#6b4a2b" />
      {tower(200, 168, true)}
      {[160, 240].map((x) => <Chhatri key={x} cx={x} y={-96} w={20} fill={w} shade={s} tip={g} />)}
    </g>
  );
}

const LANDMARK = { taj: TajMahal, hawa: HawaMahal, gateway: GatewayOfIndia, qutub: QutubMinar, charminar: Charminar, golden: GoldenTemple, meenakshi: MeenakshiTemple, mysore: MysorePalace };

/** The backdrop of a chapter (data/bands/wordWheel.js CHAPTERS): fills its parent, behind everything. */
export default function WheelScene({ scene }) {
  if (PHOTOS.has(scene.key)) {
    return (
      <>
        <img src={`/games/wheel/${scene.key}.jpg`} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full object-cover" />
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/45" />
      </>
    );
  }
  const Mark = LANDMARK[scene.key] || TajMahal;
  const id = `ww-${scene.key}`;
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={scene.sky[0]} /><stop offset="0.55" stopColor={scene.sky[1]} /><stop offset="1" stopColor={scene.sky[2]} />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={scene.front[0]} /><stop offset="1" stopColor={scene.front[1]} />
        </linearGradient>
        <radialGradient id={`${id}-sun`}><stop offset="0" stopColor={scene.sun} stopOpacity="0.95" /><stop offset="0.35" stopColor={scene.sun} stopOpacity="0.45" /><stop offset="1" stopColor={scene.sun} stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}-fade`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.5" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        <mask id={`${id}-mask`}><rect x="0" y={G} width="400" height="230" fill={`url(#${id}-fade)`} /></mask>
      </defs>
      <rect width="400" height={G} fill={`url(#${id}-sky)`} />
      <circle cx={scene.sunAt[0]} cy={scene.sunAt[1]} r="150" fill={`url(#${id}-sun)`} />
      <circle cx={scene.sunAt[0]} cy={scene.sunAt[1]} r="22" fill={scene.sun} opacity={scene.night ? 0.95 : 0.85} />
      {scene.night
        ? [[40, 60], [90, 130], [150, 40], [250, 90], [330, 50], [370, 150], [60, 220], [300, 200], [200, 150], [120, 280], [350, 290]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.9} fill="#fff" opacity="0.85" />)
        : [[70, 120, 46], [300, 190, 60], [170, 250, 38]].map(([x, y, w], i) => <g key={i} fill="#fff" opacity="0.55"><ellipse cx={x} cy={y} rx={w} ry={w * 0.22} /><ellipse cx={x + w * 0.4} cy={y - w * 0.14} rx={w * 0.55} ry={w * 0.2} /></g>)}
      {/* far haze: trees or the city, low behind the monument */}
      <path d={`M0 ${G} V${G - 26} Q30 ${G - 44} 60 ${G - 28} T120 ${G - 30} T190 ${G - 24} T260 ${G - 32} T330 ${G - 26} T400 ${G - 34} V${G} Z`} fill={scene.haze} opacity="0.55" />
      <g transform={`translate(0 ${G})`}><Mark /></g>
      {/* in front: water with the monument mirrored in it, or open ground */}
      <rect x="0" y={G} width="400" height={700 - G} fill={`url(#${id}-front)`} />
      {scene.water ? (
        <>
          <g mask={`url(#${id}-mask)`} opacity="0.6"><g transform={`translate(0 ${G}) scale(1 -0.8)`}><Mark /></g></g>
          {[18, 44, 78, 120, 170].map((y, i) => <path key={y} d={`M${20 + i * 30} ${G + y} h${90 - i * 8} M${220 - i * 20} ${G + y + 9} h${70 + i * 10}`} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity={0.35 - i * 0.04} />)}
        </>
      ) : (
        <>
          <path d={`M150 ${G} L40 700 H360 L250 ${G} Z`} fill="#fff" opacity="0.16" />
          {[[30, 20, 16], [350, 26, 18], [90, 8, 10], [310, 6, 9]].map(([x, y, r], i) => <g key={i}><rect x={x - 1.5} y={G + y - r * 0.4} width="3" height={r} fill="#5b4330" opacity="0.7" /><circle cx={x} cy={G + y - r * 0.9} r={r} fill={scene.haze} /></g>)}
        </>
      )}
    </svg>
  );
}
