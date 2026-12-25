// Offline effects reel. Stereo positioning here is illustrative, since browser
// HRTF, dynamics and room reflections depend on the player's camera and device.
import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
const entry=await build({stdin:{contents:"export * from './src/systems/Foley'; export {texture} from './src/systems/Acoustics';",resolveDir:process.cwd()},bundle:true,format:'esm',write:false});
const {renderCue,sampleRate,texture}=await import('data:text/javascript;base64,'+Buffer.from(entry.outputFiles[0].contents).toString('base64'));
const duration=15;
const mix=new Float32Array(duration*sampleRate*2);
function add(a,at,gain,pan,rate=1){
  const left=Math.cos((pan+1)*Math.PI/4),right=Math.sin((pan+1)*Math.PI/4);
  for(let i=0,j=Math.round(at*sampleRate)*2;i*rate<a.length&&j<mix.length;i++,j+=2){
    const t=j/(sampleRate*2);
    const v=a[Math.floor(i*rate)]*(typeof gain==='function'?gain(t):gain);
    mix[j]+=left*v;
    mix[j+1]+=right*v;
  }
}
function play(id,at,gain,pan=0,variant=0,rate=1){
  const a=renderCue(id,variant);
  add(a,at,gain,pan,rate);
  if(at>3&&at<12){
    add(a,at+.057,gain*.128,-pan-.18,rate*.99);
    add(a,at+.102,gain*.073,.38,rate*.97);
  }
}
add(texture('wind',duration,sampleRate),0,t=>t<3?.31:.055,-.37);
add(texture('rain',duration,sampleRate),0,t=>t<3?.17:.041,.57);
add(texture('plant',duration,sampleRate),0,t=>t>3&&t<11?.137:.02,-.21);
add(texture('rotor',duration,sampleRate),0,t=>Math.max(0,t-11)*.14,.32);
play('thunder',.15,.74,-.55);
for(let i=0;i<8;i++)play(i<4?'step_concrete':'step_metal',.35+i*.64,.82,i%2?.13:-.13,i%3);
play('keys',.34,.57,.75);
play('phone',1.65,.48,-.44);
play('vent',3.37,.67,.77);
play('groan',4.14,1,-.7,1,.84);
play('runner',5.33,.71,.56,2,1.12);
play('zombie_attack',6.38,.66,-.28);
for(let j=0;j<3;j++)play('rifle',6.73+j*.103,.69,0,j);
play('wood_hit',6.79,.76,.49);
play('flesh',6.91,.59,-.2);
play('reload',7.73,.83,.16);
play('insert',8.59,.95,.14);
play('bolt',8.93,1,.16);
play('scream',9.33,.79,.49);
play('shotgun',10.21,.85);
play('headshot',10.29,.62,.23);
play('wave_end',11.34,.83);
play('inbound',12.49,.74);
const bytes=Buffer.alloc(44+mix.length*2);
bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22);
bytes.writeUInt32LE(sampleRate,24);bytes.writeUInt32LE(sampleRate*4,28);
bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(mix.length*2,40);
mix.forEach((v,i)=>{
  const fade=Math.min(1,i/sampleRate*5,(mix.length-i)/sampleRate);
  bytes.writeInt16LE(Math.round(31000*Math.tanh(v*1.12)*fade),44+i*2);
});
mkdirSync('artifacts/audio',{recursive:true});
writeFileSync('artifacts/audio/outpost-13.wav',bytes);
