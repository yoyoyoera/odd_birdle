#!/usr/bin/env bash
# Regenerates the Android and iOS launcher icons and splash images (needs Python with Pillow).
#
#   bash mobile-app/scripts/make-icons.sh
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$here/scripts/make-launcher-icons.py"
python3 "$here/scripts/make-splash.py"
echo "icons and splash written"
