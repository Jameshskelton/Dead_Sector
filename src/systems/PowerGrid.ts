export const generator = { x: -24.5, z: 15.25 };
export const hospital = { x: 35, z: -20 };

export class PowerGrid {
  online = false;
  commissioned = false;
  tripWave = 0;
  private treatedAt = -1;

  snapshot(){
    const {online,commissioned,tripWave,treatedAt}=this;
    return {online,commissioned,tripWave,treatedAt};
  }
  reset() {
    this.online = this.commissioned = false;
    this.tripWave = 0;
    this.treatedAt = -1;
  }

  start(wave: number) {
    if (this.online) return;
    this.commissioned = this.online = true;
    this.tripWave = wave + 6;
  }

  advance(wave: number) {
    if (!this.online || wave < this.tripWave) return false;
    this.online = false;
    return true;
  }

  canTreat(wave: number) {
    return this.online && this.treatedAt !== wave;
  }

  treat(wave: number) {
    if (!this.canTreat(wave)) return false;
    this.treatedAt = wave;
    return true;
  }
}
