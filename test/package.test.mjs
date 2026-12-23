import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {platforms, currentPlatform} from '../lib/platform.mjs';
import {runNpm} from '../lib/npm.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const stageScript = join(root, 'scripts/stage.mjs');
const release = process.env.PRONTARO_TEST_RELEASE_ROOT;
const npmRun=runNpm;
const archives = ['prontaro_linux_amd64.tar.gz','prontaro_linux_arm64.tar.gz','prontaro_darwin_amd64.tar.gz','prontaro_darwin_arm64.tar.gz','prontaro_windows_amd64.zip','prontaro_windows_arm64.zip'];
test('missing optional package names the package and exits 7', () => {
  const got=spawnSync(process.execPath,[join(root,'bin/prontaro.mjs'),'mcp'],{encoding:'utf8'});
  assert.equal(got.status,7); assert.equal(got.stdout,'');
  assert.ok(got.stderr.includes(`Missing ${currentPlatform().package}.`),got.stderr);
});
function fixture(version='0.5.0') {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-stage-'));
  const vdir = join(dir, `v${version}`); mkdirSync(vdir);
  for (const name of ['SHA256SUMS','SHA256SUMS.sig',...archives]) copyFileSync(join(release,'v0.5.0',name), join(vdir,name));
  return dir;
}
function stage(version, cdn, out) { return spawnSync(process.execPath,[stageScript,version,cdn,out], {encoding:'utf8'}); }

test('bootstrap creates six empty platform packages', (t) => {
  const out=mkdtempSync(join(tmpdir(),'mcp-bootstrap-'));
  t.after(()=>rmSync(out,{recursive:true,force:true}));
  const got=spawnSync(process.execPath,[stageScript,'--bootstrap',out],{encoding:'utf8'});
  assert.equal(got.status,0,got.stderr);
  const packs=readdirSync(out).filter(x=>x.endsWith('.tgz'));
  assert.equal(packs.length,6);
  for(const name of packs) {
    const meta=JSON.parse(spawnSync('tar',['-xOzf',name,'package/package.json'],{cwd:out,encoding:'utf8'}).stdout);
    assert.equal(meta.version,'0.0.0-0'); assert.equal(meta.os.length,1); assert.equal(meta.cpu.length,1);
    assert.equal(meta.license,'SEE LICENSE IN LICENSE');
    const files=spawnSync('tar',['-tzf',name],{cwd:out,encoding:'utf8'}).stdout;
    assert.match(files,/package\/LICENSE/); assert.match(files,/package\/NOTICE/);
    assert.match(files,/package\/README.md/);
    assert.doesNotMatch(files,/bin\/prontaro/);
  }
});

test('stage and publish entry points run from a path with spaces', (t) => {
  const dir=mkdtempSync(join(tmpdir(),'prontaro entry space '));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'scripts'));mkdirSync(join(dir,'lib'));
  copyFileSync(stageScript,join(dir,'scripts/stage.mjs'));
  copyFileSync(join(root,'scripts/publish-npm.mjs'),join(dir,'scripts/publish-npm.mjs'));
  copyFileSync(join(root,'lib/platform.mjs'),join(dir,'lib/platform.mjs'));
  copyFileSync(join(root,'lib/npm.mjs'),join(dir,'lib/npm.mjs'));
  for(const name of ['NOTICE','LICENSE']) copyFileSync(join(root,name),join(dir,name));
  mkdirSync(join(dir,'cli'));
  for(const name of ['LICENSE','NOTICE','README.md','BINARY_README.md','ROOT_NOTICE']) copyFileSync(join(root,'cli',name),join(dir,'cli',name));
  const out=join(dir,'out');
  const staged=spawnSync(process.execPath,[join(dir,'scripts/stage.mjs'),'--bootstrap',out],{encoding:'utf8'});
  assert.equal(staged.status,0,staged.stderr);
  assert.equal(readdirSync(out).filter(x=>x.endsWith('.tgz')).length,6);
  const published=spawnSync(process.execPath,[join(dir,'scripts/publish-npm.mjs')],{encoding:'utf8'});
  assert.equal(published.status,1);
  assert.match(published.stderr,/Expected version X.Y.Z/);
});

test('stage uses the selected npm CLI', (t) => {
  const dir=mkdtempSync(join(tmpdir(),'mcp-npm-pin-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const fake=join(dir,'npm-cli.js');
  writeFileSync(fake,'process.stderr.write("selected npm CLI\\n");process.exit(42);\n');
  const got=spawnSync(process.execPath,[stageScript,'--bootstrap',join(dir,'out')],{
    encoding:'utf8',env:{...process.env,PRONTARO_NPM_CLI:fake}
  });
  assert.notEqual(got.status,0);
  assert.match(got.stderr,/selected npm CLI/);
});

test('npm release publishes platforms before root and resumes partial V', async () => {
  const {publishNpm}=await import('../scripts/publish-npm.mjs');
  const existing=new Set(['@prontaro/cli-linux-x64@0.6.0']);
  const events=[];
  const runner={
    view:async (name,version)=> {events.push(`view ${name}@${version}`);return version==='latest'?'0.0.0-0':existing.has(`${name}@${version}`)?version:null;},
    publish:async (name,version)=>{events.push(`publish ${name}@${version}`);existing.add(`${name}@${version}`);}
  };
  await publishNpm('0.6.0',runner);
  assert.equal(events.filter(x=>x.startsWith('publish ')).length,6);
  assert.equal(events.at(-1),'publish prontaro@0.6.0');
  for(const row of platforms) assert.ok(events.indexOf(`view ${row.package}@0.6.0`)<events.indexOf('publish prontaro@0.6.0'));
  events.length=0; await publishNpm('0.6.0',runner);
  assert.equal(events.filter(x=>x.startsWith('publish ')).length,0);
});

test('npm release refuses a late version', async () => {
  const {publishNpm}=await import('../scripts/publish-npm.mjs');
  const runner={view:async(name,version)=>version==='latest'?'0.7.0':null,publish:async()=>assert.fail('publish after late V')};
  await assert.rejects(publishNpm('0.6.0',runner),/newer.*0.7.0|0.7.0.*newer/);
});

test('stage verifies signature, SHA256 and version before any tarball', {skip:!release}, (t) => {
  for(const [which,change] of [
    ['signature', dir=>writeFileSync(join(dir,'v0.5.0/SHA256SUMS.sig'),Buffer.alloc(64).toString('base64')+'\n')],
    ['archive', dir=>writeFileSync(join(dir,'v0.5.0/prontaro_linux_amd64.tar.gz'),'bad')],
  ]) {
    const dir=fixture(); const out=join(dir,'out'); change(dir);
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const got=stage('0.5.0',dir,out);
    assert.notEqual(got.status,0,`${which}: ${got.stdout}`);
    assert.match(got.stderr, which==='signature'?/signature/:/SHA256 mismatch/);
    assert.equal(existsSync(out) && readdirSync(out).length>0,false,which);
  }
  const dir=fixture('0.6.0'); const out=join(dir,'out');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const got=stage('0.6.0',dir,out);
  assert.notEqual(got.status,0,'foreign version');
  assert.match(got.stderr,/version does not equal/);
  assert.equal(existsSync(out) && readdirSync(out).length>0,false);
});

test('valid signed release builds seven npm tarballs', {skip:!release}, (t) => {
  const dir=fixture(); const out=join(dir,'out');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const got=stage('0.5.0',dir,out);
  assert.equal(got.status,0,got.stderr);
  const packs=readdirSync(out).filter(x=>x.endsWith('.tgz'));
  assert.equal(packs.length,7);
  for(const name of packs) {
    const pack=npmRun(['pack','--dry-run','--json',join(out,name)],{encoding:'utf8'});
    assert.equal(pack.status,0,pack.stderr);
    const meta=JSON.parse(spawnSync('tar',['-xOzf',name,'package/package.json'],{cwd:out,encoding:'utf8'}).stdout);
    assert.equal(meta.version,'0.5.0');
    if(meta.name==='prontaro') {
      // the page says what the program is for; that the binaries are closed is said in README, NOTICE and LICENSE
      assert.match(meta.description,/localhost|prontaro CLI binary/);
      assert.match(spawnSync('tar',['-xOzf',name,'package/README.md'],{cwd:out,encoding:'utf8'}).stdout,/closed/i);
      assert.equal(Object.keys(meta.optionalDependencies).length,6);
      assert.ok(Object.values(meta.optionalDependencies).every(v=>v==='0.5.0'));
      assert.equal(meta.bin.prontaro,'bin/prontaro.mjs');
    } else {
      assert.equal(meta.os.length,1); assert.equal(meta.cpu.length,1);
      assert.equal(meta.preferUnplugged,true); assert.equal(meta.bin,undefined);
    }
  }
  const top=join(out,'prontaro-0.5.0.tgz');
  const own=currentPlatform();
  const linux=join(out,`prontaro-cli-${own.os}-${own.cpu}-0.5.0.tgz`);
  const install=join(dir,'install'); mkdirSync(install);
  const installed=npmRun(['install','--offline','--ignore-scripts','--no-save',top,linux],{cwd:install,encoding:'utf8'});
  assert.equal(installed.status,0,installed.stderr);
  const input='{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"smoke","version":"1"}}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}\n';
  const smoke=spawnSync(process.execPath,[join(install,'node_modules/prontaro/bin/prontaro.mjs'),'mcp'],{input,encoding:'utf8'});
  assert.equal(smoke.status,0,smoke.stderr);
  assert.deepEqual(smoke.stdout.trim().split('\n').map(x=>JSON.parse(x).id),[1,2]);
});
