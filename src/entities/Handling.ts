import type { WeaponModelKind } from './weapons';

type Optic = 'notch' | 'ghost' | 'reflex' | 'scope';

// Distances in model space. Eye relief is measured from the rear sight.
function profile(optic: Optic, height: number, rear: number, span: number, eye: number,
                 raise: number, recovery: number, drift: number[]) {
  return { optic, height, rear, span, eye, raise, recovery, drift };
}
const profiles = {
  pistol: profile('notch', .094, .085, .23, .35, .15, 13, [.1,-.25,.4]),
  hammer: profile('notch', .099, .085, .23, .33, .22, 8, [-.24,.45,.3]),
  smg: profile('ghost', .117, .08, .29, .24, .17, 12, [.1,.25,.45,.12,-.5,-.3]),
  viper: profile('reflex', .131, .06, .065, .24, .14, 13, [-.2,-.4,.18,.55,.23]),
  rifle: profile('reflex', .14, .05, .08, .22, .21, 10, [.05,.15,.35,.55,.2,-.4,-.5]),
  ak: profile('notch', .111, .06, .34, .26, .24, 8, [.15,.4,.62,.34,-.34,-.6]),
  shotgun: profile('ghost', .092, .1, .57, .28, .26, 7, [.25,-.35]),
  lmg: profile('reflex', .151, .06, .08, .26, .34, 7, [-.12,-.35,.15,.52,.45,.18,-.4]),
  marksman: profile('scope', .155, .09, .15, .15, .31, 7, [.12,-.2]),
  plasma: profile('reflex', .152, .06, .09, .23, .23, 9, [.1,-.25,.25,-.1]),
};
export function handling(kind: WeaponModelKind, id?: string) {
  if (id === 'hammer' || id === 'viper') return profiles[id];
  return profiles[kind === 'knife' ? 'pistol' : kind];
}
