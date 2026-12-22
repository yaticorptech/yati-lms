import { registerPlugin } from '@capacitor/core';

import type { WellbeingPlugin } from './definitions';

const Wellbeing = registerPlugin<WellbeingPlugin>('Wellbeing', {
  web: () => import('./web').then((m) => new m.WellbeingWeb()),
});

export * from './definitions';
export { Wellbeing };
