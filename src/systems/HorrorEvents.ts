// Data-driven dynamic horror events: location/chapter prerequisites,
// probabilities, cooldowns, one-time events, safe-room exclusion.
export type EventEffect = 'sound' | 'light' | 'visual' | 'narrative';
export interface HorrorEvent {
  id: string; name: string; chapterMin: number; probability: number;
  cooldown: number; once: boolean; safeRoomExcluded: boolean; effect: EventEffect; cue: string; message: string;
}

export const HORROR_EVENTS: HorrorEvent[] = [
  { id: 'phone', name: 'Telephone ringing in an abandoned office', chapterMin: 1, probability: 0.15, cooldown: 120, once: false, safeRoomExcluded: true, effect: 'sound', cue: 'phone', message: 'A telephone rings in an empty office.' },
  { id: 'silhouette', name: 'Silhouette behind frosted glass', chapterMin: 1, probability: 0.12, cooldown: 150, once: false, safeRoomExcluded: true, effect: 'visual', cue: 'footstep', message: 'A shape passes behind the frosted glass.' },
  { id: 'pounding', name: 'Pounding against a locked door', chapterMin: 2, probability: 0.12, cooldown: 180, once: false, safeRoomExcluded: true, effect: 'sound', cue: 'pounding', message: 'Something pounds against a locked door.' },
  { id: 'announcements', name: 'Repeating emergency announcements', chapterMin: 2, probability: 0.1, cooldown: 240, once: false, safeRoomExcluded: true, effect: 'narrative', cue: 'radio', message: 'The emergency announcement repeats, word for word.' },
  { id: 'body-vanishes', name: 'Body disappears when revisited', chapterMin: 3, probability: 0.1, cooldown: 300, once: true, safeRoomExcluded: true, effect: 'visual', cue: 'footstep', message: 'The body is gone from the ward.' },
  { id: 'vent-shaft', name: 'Infected emerges from a ventilation shaft', chapterMin: 3, probability: 0.1, cooldown: 200, once: false, safeRoomExcluded: true, effect: 'sound', cue: 'vent', message: 'Something climbs out of the ventilation shaft.' },
  { id: 'lights-off', name: 'Corridor lights shut off sequentially', chapterMin: 2, probability: 0.14, cooldown: 180, once: false, safeRoomExcluded: true, effect: 'light', cue: 'grid_off', message: 'The corridor lights die one by one.' },
  { id: 'monitor', name: 'Security monitor shows an impossible angle', chapterMin: 1, probability: 0.1, cooldown: 240, once: false, safeRoomExcluded: true, effect: 'visual', cue: 'radio', message: 'The monitor shows you from behind the glass.' },
  { id: 'radio-repeat', name: 'Radio repeats an earlier conversation', chapterMin: 3, probability: 0.12, cooldown: 300, once: false, safeRoomExcluded: true, effect: 'narrative', cue: 'radio', message: 'The radio repeats a conversation you already heard.' },
  { id: 'elevator', name: 'Elevator arrives with blood beneath its doors', chapterMin: 4, probability: 0.08, cooldown: 300, once: true, safeRoomExcluded: true, effect: 'visual', cue: 'elevator', message: 'The elevator arrives. Blood lies beneath its doors.' },
  { id: 'footsteps-stop', name: 'Distant footsteps abruptly stop', chapterMin: 1, probability: 0.14, cooldown: 150, once: false, safeRoomExcluded: true, effect: 'sound', cue: 'distant_steps', message: 'Distant footsteps stop, mid-stride.' },
  { id: 'curtain', name: 'Medical curtain moves without cause', chapterMin: 3, probability: 0.12, cooldown: 180, once: false, safeRoomExcluded: true, effect: 'visual', cue: 'curtain', message: 'A curtain drifts, though the air is still.' },
  { id: 'machinery', name: 'Machinery activates unexpectedly', chapterMin: 2, probability: 0.1, cooldown: 200, once: false, safeRoomExcluded: true, effect: 'sound', cue: 'grid_on', message: 'Machinery starts on its own.' },
  { id: 'familiar-voice', name: 'Familiar voice from an inaccessible room', chapterMin: 5, probability: 0.08, cooldown: 300, once: false, safeRoomExcluded: true, effect: 'narrative', cue: 'radio', message: 'A familiar voice calls from a locked room.' },
  { id: 'corpse-moves', name: 'Apparently dead infected changes position', chapterMin: 2, probability: 0.1, cooldown: 240, once: false, safeRoomExcluded: true, effect: 'visual', cue: 'groan', message: 'The body has moved. You did not see it move.' },
];

export interface EventState { chapter: number; inSafeRoom: boolean; }

export function eligibleEvents(events: HorrorEvent[], state: EventState, lastFired: Map<string, number>, now: number, firedOnce: Set<string>): HorrorEvent[] {
  return events.filter(e => e.chapterMin <= state.chapter && !(state.inSafeRoom && e.safeRoomExcluded)
    && !((lastFired.get(e.id) ?? -Infinity) + e.cooldown > now) && !(e.once && firedOnce.has(e.id)));
}

export class HorrorDirector {
  private lastFired = new Map<string, number>();
  private firedOnce = new Set<string>();
  private elapsed = 0;

  tryFire(state: EventState, rng: () => number): HorrorEvent | undefined {
    this.elapsed += 1;
    const candidates = eligibleEvents(HORROR_EVENTS, state, this.lastFired, this.elapsed, this.firedOnce);
    for (const e of candidates) {
      if (rng() < e.probability) {
        this.lastFired.set(e.id, this.elapsed);
        if (e.once) this.firedOnce.add(e.id);
        return e;
      }
    }
    return undefined;
  }

  reset(): void { this.lastFired.clear(); this.firedOnce.clear(); this.elapsed = 0; }
}
