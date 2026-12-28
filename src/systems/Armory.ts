import {WEAPONS} from '../entities/weapons';

export const tunes=[
  {name:'Factory',kills:0,detail:'Standard handling.',knife:'Standard balance.'},
  {name:'Lightweight',kills:8,detail:'20% less time to aim. 15% more recoil.',knife:'15% shorter swing cycle. Thrusts cost 34 stamina.'},
  {name:'Counterweight',kills:24,detail:'20% less recoil. 18% longer to aim.',knife:'Thrusts cost 20 stamina. Swing cycles take 12% longer.'},
  {name:'Field kit',kills:50,detail:'15% less reload time. 20% wider hip spread.',knife:'20% wider sweep. Thrusts cost 32 stamina.'}
];
export const finishes=[
  {name:'Issued',color:0,detail:'Original factory finish.'},
  {name:'Parkerized',color:0x677853,detail:'8 direct kills with this weapon.'},
  {name:'Oxide',color:0xa34431,detail:'24 direct kills with this weapon.'},
  {name:'Burnished brass',color:0xd99c49,detail:'50 direct kills with this weapon.'},
  {name:'Black ice',color:0x5089ac,detail:'Transmit the Outpost 13 dossier.'},
  {name:'Surgical ivory',color:0xebe1bb,detail:'Transmit the Saint Mercy dossier.'}
];

const key='dead-sector.armory.v1';
type Entry={kills:number;tune:number;finish:number};
export class Armory {
  private weapons:Record<string,Entry>={};
  private archive=new Set<number>();
  daily=false;
  constructor(){
    try{
      const data=JSON.parse(localStorage.getItem(key)??'{}');
      for(const i of data.archive??[])if(Number.isInteger(i)&&i>=0&&i<14)this.archive.add(i);
      for(const id of Object.keys(WEAPONS)){
        const saved=data.weapons?.[id];
        if(!Number.isSafeInteger(saved?.kills)||saved.kills<0)continue;
        this.entry(id).kills=saved.kills;
        for(const field of ['tune','finish'] as const)
          if(this.available(id,field,saved[field]))this.entry(id)[field]=saved[field];
      }
    }catch{/* Session progress remains available without browser storage. */}
  }
  private save(){
    try{localStorage.setItem(key,JSON.stringify({weapons:this.weapons,archive:[...this.archive]}));}catch{}
  }
  private entry(id:string){return this.weapons[id]??={kills:0,tune:0,finish:0};}
  kills(id:string){return this.entry(id).kills;}
  tune(id:string){return this.daily?0:this.entry(id).tune;}
  finish(id:string){return this.daily?0:this.entry(id).finish;}
  available(id:string,field:'tune'|'finish',index:number){
    if(!Number.isInteger(index)||index<0||this.daily)return false;
    if(index<4)return this.kills(id)>=tunes[index].kills;
    return field==='finish'&&index<6&&this.archive.has(12+index-4);
  }
  fit(id:string,field:'tune'|'finish',index:number){
    if(!this.available(id,field,index))return false;
    this.entry(id)[field]=index;
    this.save();return true;
  }
  credit(id:string){
    if(this.daily||!Object.hasOwn(WEAPONS,id))return;
    const count=++this.entry(id).kills;
    this.save();
    return tunes.find(t=>t.kills===count)?.name;
  }
  remember(index:number){
    if(!this.daily&&!this.archive.has(index)){this.archive.add(index);this.save();}
  }
  get linked(){return this.knows(12)&&this.knows(13);}
  knows(index:number){return this.archive.has(index);}
}
