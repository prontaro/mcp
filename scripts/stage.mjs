#!/usr/bin/env node
import {readFile, writeFile, mkdir, mkdtemp, copyFile, rm} from 'node:fs/promises';
import {createHash, createPublicKey, verify} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gunzipSync, inflateRawSync} from 'node:zlib';
import {spawnSync} from 'node:child_process';
import {platforms, currentPlatform} from '../lib/platform.mjs';
import {runNpm} from '../lib/npm.mjs';

const publicKey=createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b6570032100','hex'),Buffer.from('5ns4uI4jXKK70p9VggRcEvas13E3D/vHq2WQRy6Zio4=','base64')]),format:'der',type:'spki'});
const hash=b=>createHash('sha256').update(b).digest('hex');
async function get(cdnRoot,version,name) {
  if (/^https:/.test(cdnRoot)) {
    const response=await fetch(`${cdnRoot.replace(/\/$/,'')}/v${version}/${name}`,{signal:AbortSignal.timeout(120000)});
    if(!response.ok) throw new Error(`Could not read ${name}: HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  return readFile(join(cdnRoot,`v${version}`,name));
}
function extractTar(bytes,name) {
  const tar=gunzipSync(bytes);
  for(let off=0;off+512<=tar.length;) {
    const header=tar.subarray(off,off+512);
    const entry=header.subarray(0,100).toString('utf8').replace(/\0.*$/,'').replace(/^\.\//,'');
    if(!entry) break;
    const size=parseInt(header.subarray(124,136).toString('ascii').replace(/\0.*$/,'').trim()||'0',8);
    const type=header[156];
    if(entry===name && (type===0 || type===48)) return tar.subarray(off+512,off+512+size);
    off+=512+Math.ceil(size/512)*512;
  }
  throw new Error(`Archive lacks ${name}`);
}
function extractZip(bytes,name) {
  for(let off=0;off+30<=bytes.length;) {
    if(bytes.readUInt32LE(off)!==0x04034b50) break;
    const method=bytes.readUInt16LE(off+8), compressed=bytes.readUInt32LE(off+18), fileLen=bytes.readUInt16LE(off+26), extra=bytes.readUInt16LE(off+28);
    const entry=bytes.subarray(off+30,off+30+fileLen).toString('utf8');
    const start=off+30+fileLen+extra;
    if(entry===name) {
      if(bytes.readUInt16LE(off+6)&8) throw new Error('Unsupported ZIP data descriptor');
      const data=bytes.subarray(start,start+compressed);
      if(method===0) return data;
      if(method===8) return inflateRawSync(data);
      throw new Error('Unsupported ZIP compression');
    }
    off=start+compressed;
  }
  throw new Error(`Archive lacks ${name}`);
}
function extract(bytes,row) {return row.ext==='zip'?extractZip(bytes,row.executable):extractTar(bytes,row.executable);}
function manifest(row,version) {
  return {name:row.package,version,description:`prontaro CLI binary for ${row.os} ${row.cpu}. Install the prontaro package instead of this one. See LICENSE for terms.`,os:[row.os],cpu:[row.cpu],preferUnplugged:true,files:['bin','LICENSE','NOTICE','README.md'],license:'SEE LICENSE IN LICENSE',repository:{type:'git',url:'https://github.com/prontaro/mcp.git'}};
}
async function pack(pkg,out) {
  await mkdir(out,{recursive:true});
  const args=['pack',pkg,'--pack-destination',out,'--silent'];
  const run=runNpm(args,{encoding:'utf8'});
  if(run.error || run.status!==0) throw new Error(`npm pack failed: ${run.error?.message||run.stderr||run.stdout}`);
}
export async function stage(version,cdnRoot,outDir,{bootstrap=false}={}) {
  if(!bootstrap && !/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Expected version X.Y.Z');
  const binaries=new Map();
  if(!bootstrap) {
    const sums=await get(cdnRoot,version,'SHA256SUMS');
    const sig=Buffer.from((await get(cdnRoot,version,'SHA256SUMS.sig')).toString('ascii').trim(),'base64');
    if(sig.length!==64 || !verify(null,sums,publicKey,sig)) throw new Error('Invalid Ed25519 SHA256SUMS signature');
    const lines=new Map(sums.toString('utf8').trim().split('\n').map(line=>{const match=/^([0-9a-f]{64})  (\S+)$/.exec(line);if(!match) throw new Error('Invalid SHA256SUMS');return [match[2],match[1]];}));
    for(const row of platforms) {
      const bytes=await get(cdnRoot,version,row.archive);
      if(hash(bytes)!==lines.get(row.archive)) throw new Error(`SHA256 mismatch: ${row.archive}`);
      binaries.set(row.package,extract(bytes,row));
    }
    const own=currentPlatform();
    if(!own) throw new Error(`No build for ${process.platform}/${process.arch}`);
    const temp=await mkdtemp(join(tmpdir(),'prontaro-version-'));
    const binary=join(temp,own.executable);
    await writeFile(binary,binaries.get(own.package),{mode:0o755});
    const run=spawnSync(binary,['version','--json'],{encoding:'utf8'});
    await rm(temp,{recursive:true,force:true});
    if(run.status!==0 || JSON.parse(run.stdout).version!==version) throw new Error(`CLI version does not equal ${version}`);
  }
  const workspace=await mkdtemp(join(tmpdir(),'prontaro-stage-'));
  try {
  for(const row of platforms) {
    const dir=join(workspace,`${row.os}-${row.cpu}`);await mkdir(join(dir,'bin'),{recursive:true});
    await writeFile(join(dir,'package.json'),JSON.stringify(manifest(row,bootstrap?'0.0.0-0':version),null,2));
    if(!bootstrap) await writeFile(join(dir,'bin',row.executable),binaries.get(row.package),{mode:0o755});
    await copyFile(new URL('../cli/LICENSE',import.meta.url),join(dir,'LICENSE'));
    await copyFile(new URL('../cli/NOTICE',import.meta.url),join(dir,'NOTICE'));
    await copyFile(new URL('../cli/BINARY_README.md',import.meta.url),join(dir,'README.md'));
    await pack(dir,outDir);
  }
  if(!bootstrap) {
    const dir=join(workspace,'prontaro');await mkdir(join(dir,'bin'),{recursive:true});await mkdir(join(dir,'lib'));
    const optionalDependencies=Object.fromEntries(platforms.map(row=>[row.package,version]));
    await writeFile(join(dir,'package.json'),JSON.stringify({name:'prontaro',version,description:'Public HTTPS and TCP tunnels to localhost, a webhook inspector with replay, and access to IP-allowlisted databases from a static outbound IP.',keywords:['tunnel','localhost','localhost-tunnel','webhook','webhooks','webhook-inspector','port-forwarding','static-ip','static-outbound-ip','dedicated-ipv4','ip-allowlist','mcp','cli'],homepage:'https://prontaro.com/',bin:{prontaro:'bin/prontaro.mjs'},files:['bin','lib','LICENSE','NOTICE','README.md'],optionalDependencies,license:'MIT',repository:{type:'git',url:'https://github.com/prontaro/mcp.git'}},null,2));
    await copyFile(new URL('../bin/prontaro.mjs',import.meta.url),join(dir,'bin/prontaro.mjs'));
    await copyFile(new URL('../lib/platform.mjs',import.meta.url),join(dir,'lib/platform.mjs'));
    await copyFile(new URL('../LICENSE',import.meta.url),join(dir,'LICENSE'));
    await copyFile(new URL('../cli/ROOT_NOTICE',import.meta.url),join(dir,'NOTICE'));
    await copyFile(new URL('../cli/README.md',import.meta.url),join(dir,'README.md'));
    await pack(dir,outDir);
  }
  } finally { await rm(workspace,{recursive:true,force:true}); }
}
if(import.meta.main) {
  const args=process.argv.slice(2);
  const bootstrap=args[0]==='--bootstrap';
  stage(bootstrap?'0.0.0-0':args[0],bootstrap?'':args[1],bootstrap?args[1]:args[2],{bootstrap}).catch(err=>{process.stderr.write(`${err.message}\n`);process.exitCode=1;});
}
