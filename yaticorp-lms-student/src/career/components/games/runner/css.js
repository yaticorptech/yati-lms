/** Math Runner 3D's keyframes (menus, countdown, HUD). */
export const RUNNER_CSS = `
@keyframes mr-pop { from { opacity: 0; transform: translateY(14px) scale(.97); } to { opacity: 1; transform: none; } }
@keyframes mr-rise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
@keyframes mr-count { 0% { opacity: 0; transform: scale(1.8); } 25% { opacity: 1; transform: scale(1); } 80% { opacity: 1; } 100% { opacity: 0; transform: scale(.9); } }
@keyframes mr-shake { 0%,100% { transform: none; } 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
@keyframes mr-hint { 0% { opacity: 0; } 10%,80% { opacity: 1; } 100% { opacity: 0; } }
@keyframes mr-hurt { from { opacity: .55; } to { opacity: 0; } }
.mr-pop { animation: mr-pop .28s cubic-bezier(.2,.8,.2,1) both; }
.mr-rise { animation: mr-rise .5s cubic-bezier(.2,.8,.2,1) both; }
.mr-count { animation: mr-count .8s ease-out both; }
.mr-shake { animation: mr-shake .3s ease-in-out 2; }
.mr-hint { animation: mr-hint 6s ease-in-out both; }
.mr-hurt { animation: mr-hurt .7s ease-out both; }
@keyframes mr-star { 0% { opacity: 0; transform: scale(.2) rotate(-30deg); } 70% { transform: scale(1.25); } 100% { opacity: 1; transform: none; } }
@keyframes mr-glow { 0%,100% { box-shadow: 0 10px 30px -8px rgba(251,191,36,.7); } 50% { box-shadow: 0 10px 44px -4px rgba(251,191,36,.95); } }
@keyframes mr-sink { from { opacity: 0; transform: translateY(-16px) scale(1.1); } to { opacity: 1; transform: none; } }
@keyframes mr-rotate { 0%,30% { transform: rotate(0); } 60%,100% { transform: rotate(-90deg); } }
.mr-star { display: inline-block; animation: mr-star .5s cubic-bezier(.2,.8,.2,1) both; }
.mr-glow { animation: mr-glow 2.2s ease-in-out infinite; }
.mr-sink { animation: mr-sink .6s cubic-bezier(.2,.8,.2,1) both; }
.mr-rotate { animation: mr-rotate 1.8s ease-in-out infinite alternate; }
[data-reduced="true"] .mr-glow, [data-reduced="true"] .mr-rotate { animation: none; }
[data-reduced="true"] .mr-star, [data-reduced="true"] .mr-sink { animation-duration: 1ms; }
[data-reduced="true"] .mr-pop, [data-reduced="true"] .mr-rise, [data-reduced="true"] .mr-count, [data-reduced="true"] .mr-shake { animation-duration: 1ms; }
`;
