#!/usr/bin/env python3
"""Build the Android and iOS launcher assets from the same court artwork."""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps


APP = Path(__file__).resolve().parents[1]
RES = APP / "android/app/src/main/res"
SIZE = 1024
RESAMPLE = Image.Resampling.LANCZOS


def extend_edges(image, border):
    """Extend the court through the Android adaptive icon's outer margin."""
    size = image.width
    width = size + 2 * border
    extended = Image.new("RGB", (width, width))
    extended.paste(image, (border, border))
    extended.paste(image.crop((0, 0, 1, size)).resize((border, size)), (0, border))
    extended.paste(image.crop((size - 1, 0, size, size)).resize((border, size)), (border + size, border))
    extended.paste(extended.crop((0, border, width, border + 1)).resize((width, border)), (0, 0))
    bottom = border + size
    extended.paste(extended.crop((0, bottom - 1, width, bottom)).resize((width, border)), (0, bottom))
    return extended


# A seasonal icon (e.g. resources/launcher-source-christmas.png) can be given as a ready 1024px square:
#   python3 mobile-app/scripts/make-launcher-icons.py mobile-app/resources/launcher-source-christmas.png
# It keeps the everyday monochrome (themed) icon, whose shape comes from the dark marks on the cream court.
seasonal = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if seasonal:
    with Image.open(seasonal) as source:
        art = source.convert("RGB").resize((SIZE, SIZE), RESAMPLE)
else:
    with Image.open(APP / "resources/launcher-source.png") as source:
        # Trim the capture's thin transparent edge and the stray cream strip on the right.
        art = source.convert("RGB").crop((3, 0, source.width - 4, source.height)).resize((SIZE, SIZE), RESAMPLE)

art.save(APP / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png", optimize=True)

# Android shows the center 72dp of the 108dp adaptive layers.
adaptive = extend_edges(art.resize((684, 684), RESAMPLE), border=170)
if not seasonal:
  alpha = ImageOps.grayscale(adaptive).point(lambda light: max(0, min(255, (165 - light) * 5)))
  monochrome = Image.new("RGBA", adaptive.size)
  monochrome.putalpha(alpha)
  monochrome.resize((432, 432), RESAMPLE).save(RES / "mipmap-xxxhdpi/ic_launcher_monochrome.png", optimize=True)

circle = Image.new("L", art.size)
ImageDraw.Draw(circle).ellipse((0, 0, SIZE - 1, SIZE - 1), fill=255)
round_art = art.copy()
round_art.putalpha(circle)

for density, scale in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
    directory = RES / f"mipmap-{density}"
    legacy = (int(48 * scale),) * 2
    layer = (int(108 * scale),) * 2
    art.resize(legacy, RESAMPLE).save(directory / "ic_launcher.png", optimize=True)
    round_art.resize(legacy, RESAMPLE).save(directory / "ic_launcher_round.png", optimize=True)
    adaptive.resize(layer, RESAMPLE).save(directory / "ic_launcher_foreground.png", optimize=True)
