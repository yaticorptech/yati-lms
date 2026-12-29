import { registerPlugin } from '@capacitor/core';
const Wellbeing = registerPlugin('Wellbeing', {
    web: () => import('./web.js').then((m) => new m.WellbeingWeb()),
});
export * from './definitions.js';
export { Wellbeing };
