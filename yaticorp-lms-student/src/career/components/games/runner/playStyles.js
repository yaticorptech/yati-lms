// Mounted only during a run, alongside the existing runner keyframes.
export const PLAY_CSS = `
.mr-stage {
  position:relative; isolation:isolate; overflow:hidden; border-radius:26px;
  height:clamp(490px, calc(100dvh - 9rem), 960px);
  --bar:58px; --dock:0px;
  background:#129ee9; box-shadow:0 12px 32px #05245324;
}
.mr-stage .mr-frame { margin:0; zoom:1; height:100% }
.mr-stage [data-math-runner] { height:100%; min-height:0; border-radius:0 }
.mr-bar {
  position:absolute; inset:0 0 auto; height:var(--bar); z-index:35;
  display:grid; grid-template-columns:42px 1fr 42px; align-items:center;
  padding:0 12px; color:white; font-weight:900; text-shadow:0 2px 2px #00346d;
}
.mr-bar button, .mr-level {
  border:2px solid #a9f5ff; background:radial-gradient(ellipse at 33% 8%,#fffd,transparent 15%),linear-gradient(#25ccff,#0087ef 70%,#0065ce);
  box-shadow:inset 0 2px 2px #fffc,inset 0 -4px 1px #004ab777,0 4px 7px #06356966;
  border-radius:99px; transition:transform .15s;
}
.mr-bar button { display:grid; place-items:center; aspect-ratio:1; cursor:pointer }
.mr-bar button:first-child { background:linear-gradient(#ffffff63,#009aff85); backdrop-filter:blur(5px) }
.mr-bar svg { filter:drop-shadow(0 2px 1px #00408299) }
.mr-level {
  justify-self:center; display:flex; align-items:center; overflow:hidden; position:relative;
  padding:3px 4px; gap:11px; font-size:clamp(11px,3.35vw,16px); white-space:nowrap;
  background:linear-gradient(#169cffaa,#0589cde6); border-color:#64defc;
}
.mr-level span + span::before {
  content:'';position:absolute;left:-6px;top:20%;height:60%;width:1px;background:#beecff;
}
.mr-level span { position:relative; padding:3px clamp(6px,2.2vw,18px); background:linear-gradient(#105b9dcc,#004685cc); border-radius:30px }
.mr-level i { position:absolute; bottom:0; left:0; height:3px; background:#ffde55; transition:width .4s }
.mr-stage [data-hud] { top:var(--bar); padding-inline:clamp(12px,3vw,26px); padding-top:3px!important }
[data-math-runner] [data-hud] .rounded-xl {
  background:linear-gradient(#092957bb,#031431b8); border-radius:16px;
  box-shadow:inset 0 1px 2px #fff9,0 3px 7px #001d4530;
}
[data-question-slot] > span:first-child {
  box-shadow:inset 0 2px #fff9,0 3px #b94b04; border:1px solid #fff17b; font-size:21px
}
[data-hud] [data-question-slot] { padding:3px 9px 3px 6px; border-radius:12px }
[data-hud] [data-question-slot] > span:first-child { height:27px;width:27px }
[data-hud] .mr-life {
  width:22px;height:22px;filter:drop-shadow(0 2px 1px #40031699); animation:mr-bump .35s;
}
[data-hud] [data-streak] > span:last-child {
  display:grid;place-items:center;width:23px;height:23px;border-radius:50%;
  background:linear-gradient(#ffcc18,#ff8f00);color:#fff681;font-size:15px;
  box-shadow:inset 0 0 0 2px #ffe766,inset 0 0 0 4px #ee7800,0 2px #b64400;
  text-shadow:0 1px 1px #b15b00;
}
[data-hud] [data-score], [data-hud] [data-streak], [data-hud] [data-question-slot] { animation:mr-bump .32s }
[data-hud] [aria-label="Power-ups"] { flex-wrap:wrap }
.mr-quiz {
  position:absolute; inset:auto 0 var(--dock,0px); z-index:20; margin:auto;
  width:min(93%,640px); padding:18px 0 max(18px,env(safe-area-inset-bottom));
  text-align:center; font-weight:900; animation:mr-pop .24s both;
}
.mr-card {
  position:relative; display:flex; flex-direction:column; justify-content:space-between;
  margin-inline:1.2%; min-height:clamp(96px,26vw,126px);
  padding:0 4% 10px; border:3px solid #31c1ff; border-radius:clamp(22px,5vw,34px);
  background:linear-gradient(125deg,#fff6 23%,transparent 23% 32%,#fff5 32% 37%,transparent 37%),
    linear-gradient(115deg,#fff 0%,#f8f6fff5 55%,#fff9f6fa);
  color:#091e48; margin-bottom:10px;
  box-shadow:inset 0 0 0 2px #fff,inset 0 -5px 12px #bfccf144,0 2px #1767ae,0 8px 14px #07204552;
}
.mr-foliage { position:absolute; inset:0; z-index:-1; pointer-events:none }
.mr-foliage > div { position:absolute; inset:0 }
.mr-foliage .right { transform:scaleX(-1) }
.mr-foliage span {
  position:absolute; top:-12px; left:-13px; width:40px; height:40px;
  filter:drop-shadow(0 3px 2px #21350966);
}
.mr-foliage span + span { top:auto; bottom:-11px; transform:scaleY(-1) }
.mr-foliage i {
  position:absolute; bottom:0; left:14px; width:16px; height:39px;
  border-radius:95% 20% 80% 12%; transform-origin:bottom; transform:rotate(18deg);
  background:linear-gradient(105deg,#edff5b,#85cc09 40%,#d1ff36 45%,#5eb500 50%,#1b6b04);
  box-shadow:inset 1px 1px 1px #faff9877;
}
.mr-foliage i + i { transform:rotate(-21deg); height:34px }
.mr-foliage i:last-child { transform:rotate(-64deg); height:28px }
.mr-topic {
  align-self:center; margin:-17px auto 9px; padding:6px 14px; border-radius:14px;
  color:white; text-transform:uppercase; font-size:clamp(10px,2.8vw,14px); line-height:1.25;
  background:linear-gradient(#0acaff,#007afa 50%,#084fe4); text-shadow:0 2px #00449e;
  box-shadow:inset 0 2px #90faff,0 3px #073fa9,0 5px 7px #00206944;
}
.mr-card [data-question-text] {
  display:block; font-size:clamp(20px, min(5.7vw,3.2dvh),34px);
  line-height:1.16; text-wrap:balance; overflow-wrap:anywhere;
}
.mr-card [role=timer] { height:10px; margin-top:10px; background:#d7dfef; border-radius:10px; box-shadow:inset 0 2px 4px #061b4933 }
.mr-card [data-timer] { height:100%; border-radius:inherit; transition:width .12s linear, background-color .2s }
.mr-card [data-timer=normal] { background:linear-gradient(#04ccff,#007bfa) }
.mr-choice {
  --top:#04dcff; --mid:#009cff; --base:#034aff; --edge:#0029b4;
  display:flex; flex-direction:column; align-items:center; justify-content:center;
  min-width:0; min-height:clamp(60px,min(15vw,8.7dvh),86px); padding:5px 3px 7px;
  position:relative; border:2px solid #ffffffba; border-radius:clamp(18px,5vw,26px);
  background:radial-gradient(ellipse 15% 6% at 18% 5%,#fffd,transparent),
    radial-gradient(ellipse 9% 6% at 87% 7%,#fff9,transparent),
    linear-gradient(var(--top),var(--mid) 42%,var(--base));
  box-shadow:inset 0 2px 2px #fff9,inset 0 -4px 4px #00266824,0 5px var(--edge),0 7px 0 2px #ffffff65,0 10px 0 4px #38244b38,0 12px 16px #20143a47;
  color:white; text-shadow:0 2px 1px #0006; font-size:clamp(23px,6.6vw,34px);
  line-height:1.08; cursor:pointer; transition:transform .12s,filter .12s;
}
.mr-choice::before {
  content:''; position:absolute; inset:3px 12% auto; height:3px;
  background:linear-gradient(90deg,#fff9,transparent 32%,transparent 82%,#fff9); border-radius:100%;
}
.mr-choice[data-option="1"] { --top:#ffd616; --mid:#ff9500; --base:#ff4900; --edge:#b42b00 }
.mr-choice[data-option="2"] { --top:#31ff77; --mid:#00d735; --base:#009712; --edge:#006e1c }
.mr-choice small { font-size:12px; margin:1px 0 2px }
.mr-choice span { max-width:100%; overflow-wrap:anywhere }
.mr-choice[data-long] span { font-size:clamp(14px,3.6vw,22px) }
.mr-choice:focus-visible,.mr-bar button:focus-visible { outline:3px solid white; outline-offset:4px }
.mr-choice:hover { filter:brightness(1.07) }
.mr-choice:active,.mr-bar button:active { transform:translateY(4px) scale(.97);filter:brightness(.92) }
.mr-quiz[data-large=true] { width:min(95%,760px) }
.mr-quiz[data-large=true] .mr-choice:not([data-long]) { font-size:clamp(24px,7vw,39px) }
.mr-quiz[data-large=true] [data-question-text] { font-size:clamp(24px,6vw,40px) }
.mr-quiz[data-contrast=true] :is(.mr-card,.mr-topic,.mr-choice) { background:black; color:white; border:3px solid #ffe94d }
.mr-quiz[data-exit] { pointer-events:none; animation:mr-out .24s both }
.mr-quiz[data-exit] [role=timer] { visibility:hidden }
.mr-quiz[data-exit=right] [data-picked] { background:linear-gradient(#67ff9e,#00aa42); --edge:#007932 }
.mr-quiz[data-exit=wrong] [data-picked] { background:linear-gradient(#ff8188,#ef234e); --edge:#b50830; animation:mr-shake .2s }
.mr-quiz[data-exit=right] .mr-card { border-color:#34ee82; background:#dcffe5;color:#074526 }
.mr-quiz[data-exit=wrong] .mr-card { border-color:#fb4863; background:#ffe8ed;color:#761530 }
.mr-review, .mr-reward {
  position:absolute; z-index:15; pointer-events:none; text-align:center;
  inset:auto 0 calc(var(--dock,0px) + 18px); margin:auto; width:min(93%,590px);
  animation:mr-pop .22s .18s both;
}
.mr-review .mr-card { justify-content:center; min-height:0; padding-bottom:14px; margin-bottom:0 }
.mr-review .mr-topic {
  background:linear-gradient(#ff8b50,#ff4246 52%,#d61e45);
  box-shadow:inset 0 2px #ffdd99,0 3px #a81332,0 5px 7px #5f080c44;
  text-shadow:0 2px #b51739; font-size:clamp(12px,3.5vw,16px);
  animation:mr-shake .3s .35s;
}
.mr-review p { font-size:clamp(19px,5.1vw,26px); font-weight:900; line-height:1.25; overflow-wrap:anywhere }
.mr-review strong { color:#00864b; font-weight:900 }
.mr-review p + p { margin-top:5px; font-size:clamp(14px,3.7vw,18px); font-weight:650; text-wrap:balance }
.mr-review[data-contrast=true] .mr-card { background:#000; color:white; border-color:#ffdd40 }
.mr-review[data-contrast=true] strong { color:#ffdd40 }
.mr-reward { bottom:calc(var(--dock,0px) + 42px); display:flex; justify-content:center }
.mr-reward span {
  border-radius:32px; border:2px solid #fff; padding:10px 22px; color:white;
  background:linear-gradient(#40ef82,#00ad4c 60%,#00873a); font-size:clamp(18px,4vw,24px);
  font-weight:900; text-shadow:0 2px #005a26; box-shadow:inset 0 2px #bdffd2,0 5px #006b35,0 10px 16px #14243c55;
}
[data-feedback=right] i {
  position:absolute; top:50%; width:6px; height:10px; background:#ffda24;
  animation:mr-spark .75s ease-out both;
}
[data-feedback=right] i:nth-child(even) { background:#45ff96 }
[data-math-runner] [aria-label=Paused] { animation:mr-pop .2s; background:#031838e8 }
[data-math-runner] [aria-label=Paused] button { background:linear-gradient(#19cfff,#0055ec); box-shadow:0 4px #063bb1 }
[data-math-runner][data-modal=""] [data-hud] { transition:opacity .2s }
[data-math-runner][data-modal=pause] [data-hud] { opacity:0 }
@keyframes mr-bump { 50% { transform:scale(1.13) } }
@keyframes mr-spark { from { transform:rotate(var(--angle)) translateY(-18px) } to { transform:rotate(var(--angle)) translateY(-105px); opacity:0 } }
@keyframes mr-out { to { opacity:0; transform:translateY(20px) scale(.97) } }

/* The student shell owns navigation. Keep its links, overflow strip and menus intact. */
body:has(.mr-stage) [data-mobile-header] {
  height:calc(50px + env(safe-area-inset-top)); padding-top:env(safe-area-inset-top);
  background:linear-gradient(#fff,#eff7ff); box-shadow:0 2px 8px #003d7926;
}
body:has(.mr-stage) [data-mobile-header] img[alt=YATICORPX3] { max-width:min(34vw,154px) }
body:has(.mr-stage) [data-mobile-header] [aria-controls=mobile-menu],
body:has(.mr-stage) [data-mobile-header] [aria-label="Open menu"] { color:#123055; border-radius:14px; background:#e5f2ff }
body:has(.mr-stage) [data-mobile-header] [data-bell] { color:#123055 }
body:has(.mr-stage) [data-bottom-nav] { inset-inline:10px; bottom:calc(9px + env(safe-area-inset-bottom)) }
body:has(.mr-stage) .mbn-island {
  background:linear-gradient(white,#f4f5fffa); border:2px solid white;
  box-shadow:inset 0 -3px #d7dcef,0 6px 18px #101c4b40; padding:3px;
}
body:has(.mr-stage) .mbn-press { color:#576a95; font-size:clamp(10px,2.6vw,12px); font-weight:800; transition:color .2s,transform .2s }
body:has(.mr-stage) [data-bottom-nav] [aria-label="More sections"] { border-radius:0 24px 24px 0 }
@media (max-width:375px) {
  body:has(.mr-stage) .mbn-island > .mbn-press { width:14vw }
  body:has(.mr-stage) .mbn-island .overflow-x-auto > .mbn-press { min-width:17vw; padding-inline:4px }
  body:has(.mr-stage) .mbn-island .overflow-x-auto > .mbn-press:first-child { min-width:25vw }
  body:has(.mr-stage) .mbn-island .mbn-press { font-size:9.5px }
}
body:has(.mr-stage) .mbn-island .overflow-x-auto { scroll-snap-type:x mandatory }
body:has(.mr-stage) .mbn-island .overflow-x-auto > * { scroll-snap-align:start }
body:has(.mr-stage) .mbn-island .overflow-x-auto + span { width:6px }
@media (min-width:376px) and (max-width:480px) {
  body:has(.mr-stage) .mbn-island > .mbn-press { width:17vw }
  body:has(.mr-stage) .mbn-island .overflow-x-auto > .mbn-press { padding-inline:6px; min-width:19vw }
}
body:has(.mr-stage) .mbn-press svg { width:23px;height:23px;stroke-width:2.4; filter:drop-shadow(0 2px 1px #34468024) }
body:has(.mr-stage) [data-active-tab] { color:#622aff; background:radial-gradient(#ede6ff,transparent 73%) }
body:has(.mr-stage) [data-active-tab] > span:last-child { background:#622aff; box-shadow:0 0 6px #642aff80 }
@media (max-width:63.999rem), (max-height:29.999rem) {
  .mr-stage { height:100dvh; border-radius:0 }
  body:has(.mr-stage) [data-mobile-header] { padding-inline:clamp(8px,3vw,16px) }
  body:has([data-mobile-header]) .mr-stage {
    position:fixed; inset:calc(50px + env(safe-area-inset-top)) 0 0; height:auto; z-index:31;
    --dock:calc(88px + env(safe-area-inset-bottom));
  }
  .mr-stage .mr-quiz { padding-bottom:14px }
}
@media (max-height:700px) {
  .mr-stage { --bar:48px }
  .mr-bar { grid-template-columns:39px 1fr 39px; padding-inline:7px }
  .mr-card { min-height:0; padding-bottom:7px; margin-bottom:7px }
  .mr-card [role=timer] { margin-top:6px; height:7px }
  .mr-topic { margin-bottom:6px; padding:4px 8px }
  .mr-choice { min-height:54px; font-size:21px }
  .mr-stage [data-hud] { scale:.87; transform-origin:top; width:114%; left:-7% }
}
@media (max-height:480px) and (orientation:landscape) {
  .mr-stage .mr-quiz { width:96% }
  .mr-quiz > div { display:grid; grid-template-columns:1fr 1fr; align-items:center; gap:10px }
  .mr-card [data-question-text] { font-size:16px }
  .mr-topic { font-size:10px }
}
[data-reduced=true] :is(.mr-quiz,[data-hud] *,[data-feedback],[data-feedback] i,[aria-label=Paused]) { animation-duration:1ms }
@media (prefers-reduced-motion:reduce) {
  [data-math-runner] * { animation-duration:1ms!important; transition-duration:0s!important }
}
`;
