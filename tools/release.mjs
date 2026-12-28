// Package only the game and assets the production entry point needs.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const json = file => JSON.parse(readFileSync(file, 'utf8'));
const {version} = json('package.json');
const lock = json('package-lock.json');
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(lock.version, version);
assert.equal(lock.packages[''].version, version);
const html = readFileSync('dist/index.html', 'utf8');
assert.ok(html.includes('V'+version+'</div>'), 'Title screen version mismatch');
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
for (const ref of refs) {
  assert.match(ref, /^\.\/assets\/[\w-]+\.(js|css)$/);
  assert.ok(readFileSync('dist/'+ref).length, 'Empty bundle '+ref);
}
for (const ext of ['.js','.css']) assert.ok(refs.some(ref => ref.endsWith(ext)), 'Missing '+ext);

const media = [
  'art/court.glb', 'art/sectors.glb', 'audio/weapons.wav',
  ...['apron','enamel','fabric','masonry','parquet','porcelain','tread','zinc'].map(name=>'art/'+name+'.png'),
];
for (const path of media) {
  const bytes = readFileSync('dist/'+path);
  assert.ok(bytes.equals(readFileSync('public/'+path)), 'Production copy differs for '+path);
  const tag = offset => bytes.toString('ascii',offset,offset+4);
  if (path.endsWith('.glb')) {
    assert.ok(tag(0)==='glTF' && bytes.readUInt32LE(4)===2 && bytes.readUInt32LE(8)===bytes.length, path);
  } else if (path.endsWith('.wav')) {
    assert.ok(tag(0)==='RIFF' && tag(8)==='WAVE' && bytes.readUInt32LE(4)+8===bytes.length, path);
  } else {
    assert.ok(bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a' && tag(bytes.length-8)==='IEND', path);
  }
}

const name = 'Dead-Sector-v'+version+'.zip';
mkdirSync('artifacts',{recursive:true});
const temp = mkdtempSync(resolve('artifacts','release-'));
try {
  const archive = resolve(temp,name);
  const files = ['index.html', ...new Set(refs.map(ref=>ref.slice(2))), ...media];
  execFileSync('zip',['-qX',archive,...files],{cwd:'dist'});
  execFileSync('unzip',['-tq',archive]);
  const hash = createHash('sha256').update(readFileSync(archive)).digest('hex');
  renameSync(archive,'artifacts/'+name);
  writeFileSync('artifacts/'+name+'.sha256',hash+'  '+name+'\n');
  console.log('Verified '+files.length+' files in artifacts/'+name+'\nSHA-256 '+hash);
} finally {
  rmSync(temp,{recursive:true,force:true});
}
