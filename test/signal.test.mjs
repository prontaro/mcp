import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {currentPlatform} from '../lib/platform.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const fake=`#!/usr/bin/env node
let count=0;
process.on('SIGINT',()=>{count++;if(count===1){console.log('stopping');setTimeout(()=>{console.log('stopped');process.exit(0)},100)}else{console.log('double');process.exit(130)}});
console.log('ready');
setInterval(()=>{},1000);
`;
async function probe(wrapper,env) {
  const child=spawn(process.execPath,[wrapper],{env,detached:true,stdio:['ignore','pipe','pipe']});
  let out='',err='',sent=false;
  child.stdout.on('data',data=>{out+=data; if(!sent && out.includes('ready')) {sent=true;process.kill(-child.pid,'SIGINT');}});
  child.stderr.on('data',data=>{err+=data;});
  const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL')}catch{};reject(new Error(`hung: sent=${sent} out=${JSON.stringify(out)} err=${JSON.stringify(err)}`))},3000).unref();});
  assert.equal(code,0,`${out} ${err}`);
  assert.match(out,/stopping\nstopped/);assert.doesNotMatch(out,/double/);
}
test('one terminal Ctrl-C gives one graceful stop, 5/5 for each launcher',{skip:process.platform==='win32',timeout:30000},async t=>{
  const dir=mkdtempSync(join(tmpdir(),'prontaro-signal '));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const pathDir=join(dir,'path');mkdirSync(pathDir);
  const pathCli=join(pathDir,'prontaro');writeFileSync(pathCli,fake);chmodSync(pathCli,0o755);
  const pkg=join(dir,'node_modules','prontaro');mkdirSync(join(pkg,'bin'),{recursive:true});mkdirSync(join(pkg,'lib'));
  copyFileSync(join(root,'bin/prontaro.mjs'),join(pkg,'bin/prontaro.mjs'));
  copyFileSync(join(root,'lib/platform.mjs'),join(pkg,'lib/platform.mjs'));
  writeFileSync(join(pkg,'package.json'),'{"type":"module"}');
  const row=currentPlatform();const optional=join(dir,'node_modules','@prontaro',`cli-${row.os}-${row.cpu}`);mkdirSync(join(optional,'bin'),{recursive:true});
  writeFileSync(join(optional,'package.json'),'{"name":"'+row.package+'"}');
  const npmCli=join(optional,'bin',row.executable);writeFileSync(npmCli,fake);chmodSync(npmCli,0o755);
  const env={...process.env,PATH:`${process.execPath.slice(0,process.execPath.lastIndexOf('/'))}:${pathDir}:${process.env.PATH||''}`};
  for(let i=0;i<5;i++) await probe(join(root,'bin/prontaro-mcp.js'),env);
  for(let i=0;i<5;i++) await probe(join(pkg,'bin/prontaro.mjs'),env);
});
