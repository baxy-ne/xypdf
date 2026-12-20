#!/usr/bin/env bash
# Stage the xypdf Nightly-only handoff for the Arch packager.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
source_tree="$1"
work="$2"
destination="$3"
basename="$4"
stage="$work/$basename"

mkdir -p "$work"
cp -R "$source_tree" "$stage"
mkdir "$stage/bin/.xypdf-nightly"
mv "$stage/bin/xypdf" "$stage/bin/.xypdf-nightly/xypdf"
cp "$here/nightly-arch-launch.sh" "$stage/bin/xypdf"
chmod 755 "$stage/bin/xypdf"
# Keep OCR models under share/xypdf-nightly so the Arch nightly package can install
# side-by-side with stable io.github.baxyne.xypdf without file conflicts on /usr/share/xypdf.
if [[ -d "$stage/share/xypdf" ]]; then
  mv "$stage/share/xypdf" "$stage/share/xypdf-nightly"
fi
tar -C "$work" -czf "$destination/$basename.tar.gz" "$basename"
echo "wrote $destination/$basename.tar.gz"
