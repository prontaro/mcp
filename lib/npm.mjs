import {spawnSync} from 'node:child_process';
import {dirname, join} from 'node:path';

export function runNpm(args, options={}) {
  if (process.env.PRONTARO_NPM_CLI) return spawnSync(process.execPath,[process.env.PRONTARO_NPM_CLI,...args],options);
  if (process.platform==='win32') return spawnSync(process.execPath,[join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),...args],options);
  return spawnSync('npm',args,options);
}
