/* Card illustrations for group G (Master Minds, verbal), on the shared 56×56 grid: flat shapes on a rounded tile. */

const tile = (fill) => <rect x="2" y="2" width="52" height="52" rx="12" fill={fill} />;

export const THUMBS = {
  'word-wheel-trek': () => (
    <>
      {tile('#dbeafe')}
      <path d="M2 40 Q16 32 28 38 T54 36 V42 Q54 54 42 54 H14 Q2 54 2 42 Z" fill="#4ade80" />
      {[[10, 9], [16, 9], [22, 9], [16, 15], [16, 21]].map(([x, y], i) => <rect key={i} x={x} y={y} width="5.4" height="5.4" rx="1.2" fill="#2f6e45" />)}
      <circle cx="38" cy="30" r="13" fill="#fff" stroke="#2f6e45" strokeWidth="1.2" />
      <path d="M38 21 L45 33 L31 33" fill="none" stroke="#2f6e45" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      {[[38, 21], [45, 33], [31, 33]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3.4" fill="#2f6e45" />)}
    </>
  ),
  'word-relation-matrix': () => (
    <>
      {tile('#ecfdf5')}
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => (
        <rect
          key={`${r}${c}`}
          x={9 + c * 13.5}
          y={9 + r * 13.5}
          width="11"
          height="11"
          rx="2.5"
          fill={(r + c) % 3 === 1 ? '#fff' : r === 0 ? '#065f46' : '#34d399'}
          stroke={(r + c) % 3 === 1 ? '#10b981' : 'none'}
          strokeDasharray="2 1.5"
          strokeWidth="1.5"
        />
      )))}
    </>
  )
};
