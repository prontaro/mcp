#!/bin/sh
# Run after the pinned Node archive has been extracted to .ci/node.
set -eu

case "${RUNNER_OS:-}" in
  Windows)
    node="$PWD/.ci/node/node.exe"
    bootstrap="$PWD/.ci/node/node_modules/npm/bin/npm-cli.js"
    node_dir="$PWD/.ci/node"
    ;;
  Linux | macOS)
    node="$PWD/.ci/node/bin/node"
    bootstrap="$PWD/.ci/node/lib/node_modules/npm/bin/npm-cli.js"
    node_dir="$PWD/.ci/node/bin"
    ;;
  *) echo "Unsupported runner OS: ${RUNNER_OS:-unset}" >&2; exit 1 ;;
esac

"$node" "$bootstrap" install --prefix "$PWD/.ci/npm12" --ignore-scripts --no-audit --no-fund npm@12.2.3
npm_cli="$PWD/.ci/npm12/node_modules/npm/bin/npm-cli.js"
npx_cli="$PWD/.ci/npm12/node_modules/npm/bin/npx-cli.js"
test -f "$npm_cli" && test -f "$npx_cli"
version="$("$node" "$npm_cli" --version)"
[ "$version" = 12.2.3 ] || { echo "Expected npm 12.2.3, got $version" >&2; exit 1; }

mkdir -p .ci/shims
printf '#!/bin/sh\nexec "%s" "%s" "$@"\n' "$node" "$npm_cli" > .ci/shims/npm
printf '#!/bin/sh\nexec "%s" "%s" "$@"\n' "$node" "$npx_cli" > .ci/shims/npx
chmod +x .ci/shims/npm .ci/shims/npx
if [ "${RUNNER_OS:-}" = Windows ]; then
  printf '%s\n' "$(cygpath -w "$node_dir")" "$(cygpath -w "$PWD/.ci/shims")" >> "$GITHUB_PATH"
  printf 'PRONTARO_NPM_CLI=%s\n' "$(cygpath -w "$npm_cli")" >> "$GITHUB_ENV"
else
  printf '%s\n' "$node_dir" "$PWD/.ci/shims" >> "$GITHUB_PATH"
  printf 'PRONTARO_NPM_CLI=%s\n' "$npm_cli" >> "$GITHUB_ENV"
fi
