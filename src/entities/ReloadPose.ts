import * as T from 'three';
import type {WeaponRig} from './WeaponModels';
import type {WeaponModelKind} from './weapons';

const smooth=T.MathUtils.smoothstep;
const reach=new T.Vector3();
const inverse=new T.Quaternion();
const bend=new T.Quaternion();
const pitch=new T.Euler();

// Pose in weapon space. Keep the support palm attached to the moving
// magazine even when the AK rocks or the cell twists in its socket.
const sockets:Record<WeaponModelKind,[number,number,number]>={
  pistol:[-.012,-.232,.065],rifle:[-.012,-.274,-.047],ak:[-.012,-.306,-.087],
  smg:[-.012,-.273,-.046],lmg:[.104,-.147,-.011],marksman:[-.012,-.222,-.017],
  plasma:[-.014,-.224,-.022],knife:[0,0,0],shotgun:[0,0,0],
};

export const fingers=new WeakMap<T.Object3D,T.Group[][]>();
function flex(hand:T.Group,open:number,pinch:number,thumb:number,trigger=0){
  const digits=fingers.get(hand)!;
  for(let i=0;i<digits.length;i++){
    const chain=digits[i];
    for(let j=0;j<chain.length;j++){
      const finger=chain[j];
      const delta=i===4?thumb*(j===0?-.4:.48):
        (j===0?.18:.66)*open-(j===0?.07:.27)*pinch*(i===0?.65:1)
        +(i===0?trigger*(j===0?.18:.26):0);
      finger.rotation.x=finger.userData.restPitch+delta;
    }
  }
}

export function poseReload(rig:WeaponRig,kind:WeaponModelKind,id:string,t:number,empty:boolean,
  repeat=false,more=false,trigger=0){
  if(rig.gripHand){
    const grip=rig.gripHand;
    // Index off the trigger during the exchange, back on after seating.
    const safe=kind==='knife'?0:smooth(t,0,.12)-smooth(t,.87,1);
    flex(grip,0,0,0,trigger-safe*1.25);
    const right=grip.getObjectByName('wrist-pivot')!;
    inverse.copy(rig.group.quaternion).multiply(grip.quaternion).invert();
    pitch.set(kind==='knife'?.42:.57,kind==='knife'?.49:.64,0,'YXZ');
    right.quaternion.copy(inverse).multiply(bend.setFromEuler(pitch));
  }
  const hand=rig.support;
  if(!hand)return;
  const tube=kind==='shotgun',pistol=kind==='pistol';
  const pulse=(a:number,b:number,c:number)=>smooth(t,a,b)-smooth(t,b,c);
  hand.position.copy(hand.userData.rest);
  let grasp=0,charge=0,open=0,pinch=0,thumb=0;
  if(tube){
    // The same fetch pose joins consecutive shell cycles without a snap.
    grasp=(repeat?1:smooth(t,0,.23))-(more?0:smooth(t,.76,1));
    const insert=smooth(t,.21,.74)-smooth(t,.77,1);
    hand.position.z+=rig.slide.position.z;
    hand.position.lerp(reach.set(-.086+.039*insert,-.198+.083*insert,.065-.103*insert),grasp);
    const firstShell=empty&&!repeat?pulse(.14,.4,.72):0;
    hand.position.y+=.046*firstShell;
    hand.position.z-=.032*firstShell;
    hand.rotation.set(.13*grasp,.12*grasp,-.16*grasp-.38*firstShell);
    if(rig.shell){
      rig.shell.visible=t>.17&&t<.79;
      rig.shell.position.set(.041,.048,-.009-.038*smooth(t,.57,.79));
    }
    thumb=pulse(.42,.74,.96);
    pinch=grasp*(1-thumb);
    open=pulse(.73,.86,1);
  }else{
    // Empty drop-free magazines fall while the palm goes straight
    // to the belt. Partial magazines, box feeds and cells are retained.
    const eject=empty&&kind!=='ak'&&kind!=='lmg'&&kind!=='plasma';
    const fall=eject?Math.pow(smooth(t,.16,.31),2):smooth(t,.16,.34);
    const drop=fall-smooth(t,.408,.63);
    const swap=smooth(t,.32,.44);
    const box=kind==='lmg';
    const rock=kind==='ak'?.58:kind==='plasma'?-.32:kind==='smg'?.17:kind==='marksman'?.12:0;

    // Clear the feed lips before sweeping the spare up from the belt.
    const arc=drop*drop;
    const seat=smooth(t,.59,.63)-smooth(t,.63,.69);
    const depth=(box?.43:pistol?.347:.405)+.22*arc*arc;
    rig.mag.position.set(arc*(box?.17:.018-swap*.16),-drop*depth+.006*seat,
      drop*(pistol?.093:box?.036:-.04));
    rig.mag.rotation.set(rock*drop,kind==='plasma'?drop*.95:0,-arc*.26);
    if(eject)rig.mag.rotation.z+=fall*(1-swap)*.56;
    rig.mag.visible=!(eject&&t>.31&&t<.38);
    grasp=smooth(t,0,.155)-smooth(t,.665,empty&&!pistol?.91:.954);
    const [x,y,z]=sockets[kind];
    reach.set(x,id==='viper'?-.311:y,id==='viper'?-.03:z)
      .applyQuaternion(rig.mag.quaternion).add(rig.mag.position);
    hand.position.lerp(reach,grasp);
    hand.position.x-=.064*(pulse(0,.075,.155)+pulse(.665,.80,.954));
    if(eject){
      const fetch=smooth(t,.03,.27)-smooth(t,.38,.45);
      hand.position.lerp(reach.set(-.186,-.395,.13),fetch);
    }
    const stroke=empty?pulse(.73,.83,.89):0;
    if(rig.handle!==rig.mag&&rig.handle!==rig.slide){
      rig.handle.position.z=.065*stroke;
      if(kind==='marksman')rig.handle.rotation.z=.55*(smooth(t,.705,.75)-smooth(t,.89,.93));
    }
    if(empty&&!pistol){
      charge=smooth(t,.667,.75)-smooth(t,.89,1);
      const knob=kind==='marksman';
      reach.set(knob?.102:box?.06:.044,knob?.055:.036,
        knob?-.06:kind==='smg'?(id==='viper'?-.02:-.08):kind==='ak'?-.08:-.1);
      reach.applyQuaternion(rig.handle.quaternion).add(rig.handle.position);
      reach.x-=.028;reach.y+=.066;
      hand.position.lerp(reach,charge);
      // Sweep around the receiver, then settle on the charging handle.
      const sweep=pulse(.665,.707,.75)+pulse(.89,.944,1);
      hand.position.x-=.135*sweep;
      hand.position.y+=.071*sweep;
    }
    thumb=empty&&pistol?pulse(.68,.83,.92):pulse(.08,.16,.25);
    hand.rotation.set(grasp*(.18+rig.mag.rotation.x)*(1-charge)-charge*2.83,
      grasp*(rig.mag.rotation.y-.13)*(1-charge),grasp*(rig.mag.rotation.z-.24)*(1-charge)+charge*.21);
    open=pulse(0,.082,.16)+pulse(.63,.70,.77)+pulse(.89,.95,1);
    if(eject)open=Math.max(open,smooth(t,.07,.17)-smooth(t,.24,.34));
    pinch=grasp*(1-open)+charge;
  }
  flex(hand,hand.userData.vertical?-open:open,hand.userData.vertical?-pinch:pinch,thumb);
  // Counter-rotate at the wrist so rolling the palm doesn't swing the
  // entire forearm up across the sights.
  const pivot=hand.getObjectByName('wrist-pivot')!;
  inverse.copy(rig.group.quaternion).multiply(hand.quaternion).invert();
  pitch.set(0,.53+.13*grasp,.42+.04*grasp+.13*charge,'YZX');
  pivot.quaternion.copy(inverse).multiply(bend.setFromEuler(pitch));
}
