#!/bin/bash
# Builds the ZIP for the Chrome Web Store. Usage: scripts/package.sh [output.zip]
set -euo pipefail
cd "$(dirname "$0")/.."

# An explicit list rather than exclusions: a new file stays out until it is added
# here, so nothing private can slip into an upload unnoticed.
files=(
  manifest.json
  background.js
  newtab.html newtab.css newtab.js
  popup.html popup.css popup.js
  sidepanel.html sidepanel.css sidepanel.js
  blocked.html blocked.css blocked.js
  images/icon-16.png images/icon-32.png images/icon-48.png images/focus-desk-icon.png
  vendor/easymde.min.css vendor/easymde.min.js vendor/easymde.LICENSE
  vendor/marked.umd.js vendor/marked.LICENSE
  vendor/purify.min.js vendor/dompurify.LICENSE
)

version=$(sed -nE 's/^  "version": "([^"]+)".*/\1/p' manifest.json)
output=${1:-dist/focus-desk-$version.zip}
mkdir -p "$(dirname "$output")"
rm -f "$output"

for file in "${files[@]}"; do
  [ -f "$file" ] || { echo "Missing file: $file" >&2; exit 1; }
done
zip -q -X "$output" "${files[@]}"

if grep -q '000000000000-placeholder' manifest.json; then
  echo "Warning: the Google client ID is still the placeholder; Calendar will not connect." >&2
fi
echo "$output"
