#!/usr/bin/env node
import {spawn} from 'node:child_process';
import {constants} from 'node:os';
import {resolveBinary} from '../lib/platform.mjs';
const result=resolveBinary();
if (result.error) { process.stderr.write(result.error+'\n'); process.exitCode=7; }
else {
  const child=spawn(result.path,process.argv.slice(2),{stdio:'inherit',shell:false});
  process.on('SIGINT',()=>{});
  for(const signal of ['SIGTERM','SIGHUP']) process.on(signal,()=>{ if(!child.killed) child.kill(signal); });
  child.on('error',()=>{process.stderr.write('Could not start prontaro CLI. Reinstall it: https://prontaro.com/docs/cli/npm/\n');process.exitCode=7;});
  child.on('exit',(code,signal)=>{process.exitCode=code??(128+constants.signals[signal]);});
}
