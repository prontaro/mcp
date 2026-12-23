#!/usr/bin/env node
'use strict';
const {accessSync, statSync, constants} = require('node:fs');
const {constants: signalConstants} = require('node:os');
const {delimiter, join} = require('node:path');
const {spawn} = require('node:child_process');

function findCLI(pathValue = process.env.PATH || '', platform = process.platform) {
  const name = platform === 'win32' ? 'prontaro.exe' : 'prontaro';
  for (const dir of pathValue.split(platform === 'win32' ? ';' : delimiter)) {
    if (!dir) continue;
    const path = join(dir.replace(/^"|"$/g, ''), name);
    try { accessSync(path, constants.X_OK); if(statSync(path).isFile()) return path; } catch {}
  }
  return null;
}

function main(argv = process.argv.slice(2)) {
  const cli = findCLI();
  if (!cli) {
    process.stderr.write('prontaro CLI not found in PATH. Install it: https://prontaro.com/docs/cli/overview/\n');
    process.exitCode = 7;
    return;
  }
  const child = spawn(cli, ['mcp', ...argv], {stdio: 'inherit', shell: false});
  process.on('SIGINT', () => {});
  for (const signal of ['SIGTERM', 'SIGHUP']) {
    process.on(signal, () => { if (!child.killed) child.kill(signal); });
  }
  child.on('error', () => { process.stderr.write('Could not start prontaro CLI. Reinstall it: https://prontaro.com/docs/cli/overview/\n'); process.exitCode = 7; });
  child.on('exit', (code, signal) => { process.exitCode = code ?? (128 + signalConstants.signals[signal]); });
}
if (require.main === module) main();
module.exports = {findCLI, main};
