import {createRequire} from 'node:module';
import {join} from 'node:path';

// The archive, npm metadata and runtime package are selected from this one table.
export const platforms = [
  {goos:'linux', goarch:'amd64', os:'linux', cpu:'x64', ext:'tar.gz'},
  {goos:'linux', goarch:'arm64', os:'linux', cpu:'arm64', ext:'tar.gz'},
  {goos:'darwin', goarch:'amd64', os:'darwin', cpu:'x64', ext:'tar.gz'},
  {goos:'darwin', goarch:'arm64', os:'darwin', cpu:'arm64', ext:'tar.gz'},
  {goos:'windows', goarch:'amd64', os:'win32', cpu:'x64', ext:'zip'},
  {goos:'windows', goarch:'arm64', os:'win32', cpu:'arm64', ext:'zip'},
].map(x => ({...x, archive:`prontaro_${x.goos}_${x.goarch}.${x.ext}`, package:`@prontaro/cli-${x.os}-${x.cpu}`, executable:x.os==='win32'?'prontaro.exe':'prontaro'}));

export function currentPlatform(platform=process.platform, arch=process.arch) {
  return platforms.find(x => x.os===platform && x.cpu===arch);
}

export function resolveBinary(platform=process.platform, arch=process.arch, require=createRequire(import.meta.url)) {
  const row=currentPlatform(platform,arch);
  if (!row) return {error:`No prontaro CLI build for ${platform}/${arch}. See https://prontaro.com/docs/cli/npm/`};
  try { return {path:join(require.resolve(`${row.package}/package.json`),'..','bin',row.executable)}; }
  catch { return {error:`Missing ${row.package}. See https://prontaro.com/docs/cli/npm/`}; }
}
