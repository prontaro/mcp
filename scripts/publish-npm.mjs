#!/usr/bin/env node
import {join} from 'node:path';
import {platforms} from '../lib/platform.mjs';
import {runNpm} from '../lib/npm.mjs';

const parts=s=>s.split(/[.-]/).slice(0,3).map(Number);
function compare(a,b) {const x=parts(a),y=parts(b);for(let i=0;i<3;i++) if(x[i]!==y[i]) return x[i]-y[i];return 0;}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function publishNpm(version,runner,{deadlineMs=15*60000,sleep=wait,now=Date.now}={}) {
  if(!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected version X.Y.Z');
  const latest=await runner.view('prontaro','latest');
  if(latest && compare(version,latest)<0) throw new Error(`prontaro@latest ${latest} is newer than ${version}. Release a newer CLI version.`);
  for(const row of platforms) {
    if(await runner.view(row.package,version)!==version) await runner.publish(row.package,version);
  }
  const deadline=now()+deadlineMs;
  for(const row of platforms) {
    while(await runner.view(row.package,version)!==version) {
      if(now()>=deadline) throw new Error(`npm pending: ${row.package}@${version} is not visible yet. Retry the same release.`);
      await sleep(10000);
    }
  }
  if(await runner.view('prontaro',version)!==version) await runner.publish('prontaro',version);
}

function npm(args,{missing=false}={}) {
  const result=runNpm(args,{encoding:'utf8'});
  if(result.error) throw new Error(`npm ${args[0]} failed: ${result.error.message}`);
  if(result.status===0) return result.stdout.trim();
  if(missing && /E404|404 Not Found|No match found/.test(result.stderr)) return null;
  throw new Error(`npm ${args[0]} failed: ${result.stderr.trim()}`);
}
if(import.meta.main) {
  const [version,outDir]=process.argv.slice(2);
  const runner={
    view:async(name,tag)=>npm(['view',`${name}@${tag}`,'version'],{missing:true}),
    publish:async(name,v)=>{
      const file=name==='prontaro'?`prontaro-${v}.tgz`:`prontaro-cli-${name.split('cli-')[1]}-${v}.tgz`;
      try { npm(['publish',join(outDir,file),'--access','public','--provenance']); }
      catch(err) {
        // npm is still processing an earlier publish of this version: it is ours, wait for it below.
        if(!/E409|previously (staged|published) version/.test(err.message)) throw err;
      }
    }
  };
  publishNpm(version,runner).catch(err=>{process.stderr.write(`${err.message}\n`);process.exitCode=1;});
}
