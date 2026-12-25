const step=1/60;
const maxSteps=5;

// The renderer sees wall time. Gameplay consumes whole fixed steps only.
// Keep the fractional step even under load and report discarded whole ticks.
export class SimulationClock {
  private pending=0;
  steps=0;
  droppedMs=0;

  advance(ms:number,tick:(dt:number)=>boolean){
    this.pending+=ms/1000;
    this.steps=0;
    this.droppedMs=0;
    while(this.pending>=step && this.steps<maxSteps){
      this.pending-=step;
      this.steps++;
      if(!tick(step)){
        // A pause, draft or run ending took effect inside the tick.
        this.pending=0;
        return;
      }
    }
    if(this.pending>=step){
      const discarded=Math.floor(this.pending/step)*step;
      this.pending-=discarded;
      this.droppedMs=discarded*1000;
    }
  }
}
