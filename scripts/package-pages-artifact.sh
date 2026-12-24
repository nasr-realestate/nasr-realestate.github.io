#!/usr/bin/env bash
# Package an already-validated Pages build without discarding .well-known.
set -euo pipefail
if [ "$#" -ne 2 ]; then
  echo 'Usage: package-pages-artifact.sh SITE_DIR OUTPUT_TAR' >&2
  exit 2
fi
site=$1
output=$2
fail() {
  printf '::error title=Pages artifact::%s\n' "$1"
  printf '%s\n' "$1" >&2
  exit 1
}
[ -d "$site" ] || fail 'Site directory is missing'
[ -s "$site/.well-known/mcp.json" ] || fail 'Missing .well-known/mcp.json'
for path in app docs scripts server.js AGENTS.md MASTER_AGENT_CONSTITUTION.md my-desk; do
  [ ! -e "$site/$path" ] || fail "Unexpected internal path: $path"
done
if find "$site" -type l -print -quit | grep -q .; then
  fail 'Symlinks are not permitted in the Pages artifact'
fi
# Preserve only the intentionally public hidden directory; fail closed on surprises.
if find "$site" -mindepth 1 -name '.*' ! -name '.well-known' -print -quit | grep -q .; then
  fail 'Unexpected hidden file or directory in the Pages artifact'
fi
# GitHub Pages expects a tar archive inside the github-pages artifact.
# Unlike upload-pages-artifact@v4, this preserves .well-known and other dotfiles.
tar --directory "$site" --exclude=.git --exclude=.github -cf "$output" . || fail 'Could not create Pages tar archive'
if ! tar -tf "$output" | awk '$0 == "./.well-known/mcp.json" { found = 1 } END { exit !found }'; then
  fail '.well-known/mcp.json was not archived'
fi
