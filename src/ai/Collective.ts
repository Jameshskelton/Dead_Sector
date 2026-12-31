import type {Zombie} from '../entities/Zombies';

export type Pattern='listen'|'gather'|'procession'|'siege'|'fixation'|'imitate';
const patterns:Pattern[]=['listen','gather','procession','siege','fixation','imitate'];
type Point={x:number;z:number};

// Borrow the short listening pose only from idle infected. Noise, sight,
// damage and melee reach already interrupt this pose in the perception loop.
export function faceSignal(actors:readonly Zombie[],site:Point,player:Point){
  let count=0;
  for(const z of actors){
    if(!z.active||z.state!=='wander'||z.def.id!=='shambler'||z.trauma.down||
      z.mind.memory>0||z.mind.sight||z.mind.strength>0||z.tactics.breach||
      z.tactics.divert||z.tactics.lunge)continue;
    const d=Math.hypot(z.pos.x-player.x,z.pos.z-player.z);
    if(d<7||d>24||Math.hypot(z.pos.x-site.x,z.pos.z-site.z)<1)continue;
    z.mind.remember(site.x,site.z,2.8);
    z.mind.pattern='listen';
    if(++count===4)break;
  }
  return count;
}

// Only a witness can pass on a player's last known position. Other destinations
// are physical features or the position of another infected.
export function coordinate(actors:readonly Zombie[], gates:Point[], site:Point, draw:()=>number, pattern=patterns[Math.floor(draw()*patterns.length)]){
  const eligible=actors.filter(z=>z.active&&z.def.id==='shambler'&&!z.trauma.down&&
    (z.state==='pursue'||z.state==='wander'||z.state==='search')&&!z.tactics.breach&&!z.tactics.divert);
  if(eligible.length<2)return;
  const lead=eligible.find(z=>z.mind.sight)??eligible[Math.floor(draw()*eligible.length)];
  const group=eligible.filter(z=>z.pos.distanceToSquared(lead.pos)<24*24&&Math.abs(z.pos.y-lead.pos.y)<2);
  const doors=gates.slice().sort((a,b)=>Math.hypot(a.x-lead.pos.x,a.z-lead.pos.z)-Math.hypot(b.x-lead.pos.x,b.z-lead.pos.z));
  if(pattern==='siege'&&!doors.length)pattern='procession';
  // Snapshot the destination before setting memories on the participating actors.
  const point=pattern==='fixation'?site:pattern==='procession'&&lead.mind.memory>0?lead.mind:lead.pos;
  const destination={x:point.x,z:point.z};
  const participants=group.filter(z=>!z.mind.sight&&z.mind.strength<=0&&!z.tactics.lunge).slice(0,7);
  if(participants.length<(lead.mind.sight?1:2))return;
  let count=0;
  for(const z of participants){
    const m=z.mind;
    const target=pattern==='siege'?doors[count%Math.min(2,doors.length)]:destination;
    m.remember(target.x,target.z,pattern==='listen'?1.8:pattern==='imitate'?2.6:9);
    m.pattern=pattern;
    m.delay=pattern==='procession'?count*.48:0;
    count++;
  }
  return {pattern,source:lead.pos};
}
