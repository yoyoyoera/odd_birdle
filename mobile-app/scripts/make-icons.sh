#!/usr/bin/env bash
# Regenerates the Android and iOS launcher icons and splash images.
# Needs Python with Pillow for launcher art and ImageMagick 6 (`convert`) for the splash.
#
#   bash mobile-app/scripts/make-icons.sh
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$here/scripts/make-launcher-icons.py"
src="$here/resources/icon-source.png"
res="$here/android/app/src/main/res"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

CREAM='#F0E6D6'   # court colour of the splash art
PAGE='#182223'    # page background of the game (index.html --page)

# 1. Cut the shuttle out of the art as a clean alpha mask (cream -> transparent,
#    dark -> opaque) so its anti-aliased edges carry no cream fringe.
convert "$src" -crop 300x470+288+90 +repage -colorspace Gray -negate \
  -level 20%,65% "$tmp/mask.png"
convert "$tmp/mask.png" -trim +repage "$tmp/mask.png"

# shuttle <colour> <canvas px> <shuttle height as a fraction of canvas> <out>
shuttle() {
  local h
  h=$(awk -v c="$2" -v f="$3" 'BEGIN { printf "%d", c * f }')
  convert -size "$2x$2" xc:none \
    \( -size "$2x$2" "xc:$1" \( "$tmp/mask.png" -resize "x$h" -background black -gravity center -extent "$2x$2" \) \
       -compose CopyOpacity -composite \) \
    -gravity center -compose Over -composite "$4"
}

# 2. Android 12+ splash icon (288dp canvas, content inside the 192dp circle): cream
#    shuttle on the dark page colour that the theme uses as the splash background.
mkdir -p "$res/drawable-xxxhdpi"
shuttle "$CREAM" 1152 0.40 "$tmp/splash-icon.png"
convert "$tmp/splash-icon.png" -strip "$res/drawable-xxxhdpi/splash_icon.png"

# 3. Pre-Android 12 splash bitmaps (window background while the WebView starts).
splash() { # <w> <h> <out> [shuttle height as a fraction of the shorter side, default 0.30]
  local m h
  m=$(( $1 < $2 ? $1 : $2 ))
  h=$(awk -v m="$m" -v f="${4:-0.30}" 'BEGIN { printf "%d", m * f }')
  convert -size "$1x$2" "xc:$PAGE" \
    \( -size "$1x$2" "xc:$CREAM" \( "$tmp/mask.png" -resize "x$h" -background black -gravity center -extent "$1x$2" \) \
       -compose CopyOpacity -composite \) \
    -gravity center -compose Over -composite -strip "$3"
}
splash 480 320 "$res/drawable/splash.png"
for spec in mdpi:320x480 hdpi:480x800 xhdpi:720x1280 xxhdpi:960x1600 xxxhdpi:1280x1920; do
  d=${spec%%:*}; wh=${spec##*:}; w=${wh%x*}; h=${wh#*x}
  splash "$w" "$h" "$res/drawable-port-$d/splash.png"
  splash "$h" "$w" "$res/drawable-land-$d/splash.png"
done

# 4. iOS launch-screen image (cream shuttle on the page colour).
ios="$here/ios/App/App/Assets.xcassets"
if [ -d "$ios" ]; then
  # Aspect-fill crops the square to the landscape screen (about 46% of its height
  # shows on a 19.5:9 iPhone), so 0.14 gives a shuttle about 30% of the screen height.
  splash 2732 2732 "$tmp/ios-splash.png" 0.14
  for f in splash-2732x2732.png splash-2732x2732-1.png splash-2732x2732-2.png; do
    convert "$tmp/ios-splash.png" -alpha off "PNG24:$ios/Splash.imageset/$f"
  done
fi

echo "icons and splash written under $res${ios:+ and $ios}"
