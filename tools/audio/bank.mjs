// Three dry takes per weapon. Fixed slots make the bank a single request.
import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
const bundle=await build({entryPoints:['src/systems/Foley.ts'],bundle:true,format:'esm',write:false});
const {renderCue,sampleRate,shotIds,shotDuration}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const stride=Math.round(sampleRate*shotDuration);
const bytes=Buffer.alloc(44+stride*shotIds.length*3*2);
bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length-8,4); bytes.write('WAVEfmt ',8);
bytes.writeUInt32LE(16,16); bytes.writeUInt16LE(1,20); bytes.writeUInt16LE(1,22);
bytes.writeUInt32LE(sampleRate,24); bytes.writeUInt32LE(sampleRate*2,28);
bytes.writeUInt16LE(2,32); bytes.writeUInt16LE(16,34); bytes.write('data',36); bytes.writeUInt32LE(bytes.length-44,40);
for(const [index,id] of shotIds.entries())for(let variant=0;variant<3;variant++){
  const samples=renderCue(id,variant);
  if(!samples.length || samples.length>stride)throw Error(id);
  const offset=(index*3+variant)*stride;
  samples.forEach((v,i)=>bytes.writeInt16LE(Math.round(v*32767),44+(offset+i)*2));
}
mkdirSync('public/audio',{recursive:true});
writeFileSync('public/audio/weapons.wav',bytes);
