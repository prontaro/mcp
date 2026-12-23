import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
const launcher = join(root, 'bin/prontaro-mcp.js');
const run = (path, args = [], input = '') => spawnSync(process.execPath, [launcher, ...args], {env: {...process.env, PATH: process.platform === 'win32' ? path : `${path}:/usr/bin:/bin`}, input, encoding: 'utf8'});

test('PATH launcher preserves arguments, exit and stdout', {skip: process.platform === 'win32'}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-path-'));
  const fake = join(dir, 'prontaro');
  writeFileSync(fake, '#!/bin/sh\nprintf "%s\\n" "$*"\nexit 23\n'); chmodSync(fake, 0o755);
  const got = run(dir, ['--read-only']);
  assert.equal(got.stdout, 'mcp --read-only\n'); assert.equal(got.status, 23);
});

test('missing PATH gives installer and code 7 with empty stdout', () => {
  const got = run(mkdtempSync(join(tmpdir(), 'mcp-empty-')));
  assert.equal(got.status, 7); assert.equal(got.stdout, '');
  assert.equal(got.stderr.trim(), 'prontaro CLI not found in PATH. Install it: https://prontaro.com/docs/cli/overview/');
});

test('manifest identity and bootstrap refusal', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json')));
  const server = JSON.parse(readFileSync(join(root, 'server.json')));
  assert.equal(pkg.mcpName, server.name); assert.equal(pkg.version, server.version);
  assert.ok(server.description.includes('requires prontaro CLI 0.5.0+'));
  assert.ok(server.description.length <= 100);
  const stub = spawnSync(process.execPath, [join(root, 'bootstrap/prontaro/bin/prontaro.js')], {encoding:'utf8'});
  assert.notEqual(stub.status, 0); assert.match(stub.stderr, /install/i); assert.equal(stub.stdout, '');
});

test('Windows lookup uses PATH exe and ignores cwd', () => {
  const finder = createRequire(import.meta.url)(launcher).findCLI;
  const dir = mkdtempSync(join(tmpdir(), 'mcp-win-'));
  writeFileSync(join(dir, 'prontaro.exe'), 'binary');
  chmodSync(join(dir, 'prontaro.exe'), 0o755);
  assert.equal(finder(dir, 'win32'), join(dir, 'prontaro.exe'));
  assert.equal(finder(`${mkdtempSync(join(tmpdir(), 'mcp-empty-'))};${dir}`, 'win32'), join(dir, 'prontaro.exe'));
  assert.equal(finder('', 'win32'), null);
});

test('real CLI keeps JSON-RPC stdout clean', {skip: !process.env.PRONTARO_CLI_PATH}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'mcp-real-'));
  const cli = join(dir, process.platform === 'win32' ? 'prontaro.exe' : 'prontaro');
  writeFileSync(cli, readFileSync(process.env.PRONTARO_CLI_PATH)); chmodSync(cli, 0o755);
  const input = [
    {jsonrpc:'2.0', id:1, method:'initialize', params:{protocolVersion:'2025-03-26', capabilities:{}, clientInfo:{name:'smoke', version:'1'}}},
    {jsonrpc:'2.0', id:2, method:'tools/list', params:{}}
  ].map(x => JSON.stringify(x)).join('\n') + '\n';
  const got = run(dir, [], input);
  assert.equal(got.status, 0, got.stderr);
  const frames = got.stdout.trim().split('\n').map(JSON.parse);
  assert.deepEqual(frames.map(x => x.id), [1,2]);
  assert.ok(frames[1].result.tools.length > 0);
});
