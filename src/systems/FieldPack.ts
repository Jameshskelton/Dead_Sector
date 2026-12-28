export const supplies = {
  dressing: {name:'Dressing',size:1,detail:'Stop bleeding and heal 20 HP.'},
  kit: {name:'Trauma kit',size:2,detail:'Heal fully, splint a leg and stop bleeding.'},
  serum: {name:'Antiviral',size:1,detail:'Clear infection and reduce signal exposure by 35.'},
  ammo: {name:'Loose rounds',size:1,detail:'Recover reserve rounds scaled by difficulty.'},
  frag: {name:'Fragmentation grenade',size:2,detail:'Move a grenade to your belt.'},
  scrap: {name:'Salvage',size:1,detail:'Use 2 for a dressing. Other options include ammunition, construction and repairs.'},
};
export type Supply=keyof typeof supplies;
type Patient={health:number;maxHealth:number;grenades:number};

export class FieldPack {
  readonly capacity=12;
  readonly items={dressing:2,kit:1,serum:0,ammo:0,frag:0,scrap:0};
  bleeding=false;
  infected=false;
  limping=false;
  private hits=0;
  private elapsed=0;
  snapshot(){
    const {items,bleeding,limping,infected,hits,elapsed}=this;
    return {items:{...items},bleeding,limping,infected,hits,elapsed};
  }
  get used(){
    let n=0;
    for(const key in supplies){
      const id=key as Supply;
      n+=this.items[id]*supplies[id].size;
    }
    return n;
  }
  get condition(){
    return [this.bleeding?'BLEEDING':'',this.infected?'INFECTED':'',this.limping?'LIMPING':''].filter(Boolean).join(' · ')||'STABLE';
  }
  get speed(){return (this.limping?.8:1)*(this.infected?.9:1);}
  wound(damage:number,bite:boolean){
    if(bite)this.infected=true;
    if(++this.hits%3===0)this.bleeding=true;
    if(damage>=30)this.limping=true;
  }
  treat(){this.bleeding=this.infected=this.limping=false;}
  tick(dt:number,p:Patient){
    if(!this.bleeding){this.elapsed=0;return;}
    this.elapsed+=dt;
    while(this.elapsed>=2){
      this.elapsed-=2;
      if(p.health>15)p.health=Math.max(15,p.health-2);
    }
  }
  take(id:Supply){
    if(this.used+supplies[id].size>this.capacity)return false;
    this.items[id]++;
    return true;
  }
  craftAmmo(){
    if(this.items.scrap<2)return false;
    this.items.scrap-=2;
    this.items.ammo++;
    return true;
  }
  use(id:Supply,p:Patient,ammo:()=>boolean,exposed=false){
    if(!this.items[id])return 'Empty';
    switch(id){
      case 'dressing':
      case 'kit':
        if(!this.bleeding && !(id==='kit'&&this.limping) && p.health>=p.maxHealth)return 'Already healthy';
        this.bleeding=false;
        if(id==='kit')this.limping=false;
        p.health=id==='kit'?p.maxHealth:Math.min(p.maxHealth,p.health+20);
        break;
      case 'serum':
        if(!this.infected&&!exposed)return 'No infection';
        this.infected=false;
        break;
      case 'ammo':
        if(!ammo())return 'Reserve full · equip a depleted gun';
        break;
      case 'frag':
        if(p.grenades>=4)return 'Grenade belt full';
        p.grenades++;
        break;
      case 'scrap':
        if(this.items.scrap<2)return 'Need two salvage';
        this.items.scrap--;
        this.items.dressing++;
    }
    this.items[id]--;
    return '';
  }
}
