// Campaign completion ranking: D–S from kills, headshot rate, time, and
// documents recovered (recordings + documents tracked via tapes count).
export type Rank = 'D' | 'C' | 'B' | 'A' | 'S';

export function rankScore(stats: { kills: number; headshots: number; duration: number; tapes: number }): Rank {
  const headRate = stats.kills > 0 ? stats.headshots / stats.kills : 0;
  const timeBonus = stats.duration <= 5400 ? 1 : 0.8; // 90 min target
  const score = (headRate * 40 + Math.min(1, stats.kills / 300) * 30 + stats.tapes * 10 + (timeBonus - 0.8) * 20);
  if (score >= 80) return 'S';
  if (score >= 65) return 'A';
  if (score >= 45) return 'B';
  if (score >= 25) return 'C';
  return 'D';
}

export function dailySeed(date=new Date()){
  const day=date.toISOString().slice(0,10);
  const seed=Math.imul(Number(day.replaceAll('-','')),0x9e3779b1)>>>0;
  return {day,seed};
}

export class RunReport {
  shots=0;
  hits=0;
  damage=0;
  streak=0;
  best=0;
  lowest=100;
  constructed=0;
  lost=0;
  collected=0;
  dark=0;
  stress=0;
  decisions:string[]=[];
  kill(){
    this.best=Math.max(this.best,++this.streak);
  }
  hurt(before:number,after:number){
    if(after>=before)return;
    this.damage+=before-Math.max(0,after);
    this.streak=0;
    if(after>0)this.lowest=Math.min(this.lowest,after);
  }
  grade(wave:number,kills:number,headshots:number,escaped:boolean,complete:boolean){
    const score=Math.min(42,wave*1.4)+Math.min(15,this.best*.5)+
      15*this.hits/Math.max(1,this.shots)+15*headshots/Math.max(kills,1)+
      Math.min(8,this.collected*.5)+(escaped?12:0)+(complete?10:0);
    return complete&&score>=94?'S+':score>=84?'S':score>=70?'A':
      score>=54?'B':score>=37?'C':score>=18?'D':'F';
  }
}
