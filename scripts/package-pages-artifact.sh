#!/usr/bin/env bash
# Package an already-validated Pages build without discarding .well-known.
set -euo pipefail
if [ "$#" -ne 2 ]; then
  echo 'Usage: package-pages-artifact.sh SITE_DIR OUTPUT_TAR' >&2
  exit 2
fi
site=$1
output=$2
[ -d "$site" ] || { echo 'Site directory is missing' >&2; exit 1; }
[ -s "$site/.well-known/mcp.json" ] || { echo 'Missing .well-known/mcp.json' >&2; exit 1; }
for path in app docs scripts server.js AGENTS.md MASTER_AGENT_CONSTITUTION.md; do
  [ ! -e "$site/$path" ] || { echo "Unexpected internal path: $path" >&2; exit 1; }
done
if find "$site" -type l -print -quit | grep -q .; then
  echo 'Symlinks are not permitted in the Pages artifact' >&2
  exit 1
fi
# Preserve only the intentionally public hidden directory; fail closed on surprises.
if find "$site" -mindepth 1 -name '.*' ! -name '.well-known' -print -quit | grep -q .; then
  echo 'Unexpected hidden file or directory in the Pages artifact' >&2
  exit 1
fi
# GitHub Pages expects a tar archive inside the github-pages artifact.
# Unlike upload-pages-artifact@v4, this preserves .well-known and other dotfiles.
tar --directory "$site" --exclude=.git --exclude=.github -cf "$output" .
if ! tar -tf "$output" | grep -Fxq './.well-known/mcp.json'; then
  echo '.well-known/mcp.json was not archived' >&2
  exit 1
fi
