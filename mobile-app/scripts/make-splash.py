#!/usr/bin/env python3
"""Splash images in the style of the current app icon: two rackets, the shuttle, the net and the floor line on cream."""

from pathlib import Path

from PIL import Image, ImageDraw

APP = Path(__file__).resolve().parents[1]
RES = APP / "android/app/src/main/res"
IOS = APP / "ios/App/App/Assets.xcassets/Splash.imageset"
CREAM = "#EFE5D5"  # the icon's sky; also splash_background in values/ic_launcher_background.xml
CENTRE = (257, 221)  # middle of the drawing, in the icon's 512 units
HEIGHT = 341


def splash(width, height, scale, background=CREAM):
    """The drawing centred on a width x height canvas, `scale` pixels per icon unit, drawn at 4x for smooth edges."""
    k = scale * 4
    image = Image.new("RGBA", (width * 4, height * 4), background or (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    def at(x, y):
        return (width * 2 + (x - CENTRE[0]) * k, height * 2 + (y - CENTRE[1]) * k)

    def box(x0, y0, x1, y1):
        return [*at(x0, y0), *at(x1, y1)]

    draw.rounded_rectangle(box(22, 380, 492, 392), radius=6 * k, fill="#9B8164")
    draw.rectangle(box(250, 238, 261, 386), fill="#75614C")
    draw.rounded_rectangle(box(232, 235, 279, 246), radius=2 * k, fill="#75614C")
    for x, y, fill, edge in ((122, 167, "#CEDFA9", "#554838"), (390, 272, "#DDB595", "#774A34")):
        draw.ellipse(box(x - 62, y - 62, x + 62, y + 62), fill=edge)
        draw.ellipse(box(x - 55, y - 55, x + 55, y + 55), fill=fill)
    draw.polygon([at(253, 51), at(344, 143), at(215, 180)], fill="#554737")
    return image.resize((width, height), Image.Resampling.LANCZOS)


def flat(width, height, fraction):
    return splash(width, height, min(width, height) * fraction / HEIGHT).convert("RGB")


# Android 12+: a 1152px canvas whose content must stay inside the middle circle (768px across).
(RES / "drawable-xxxhdpi").mkdir(exist_ok=True)
splash(1152, 1152, 1.28, background=None).save(RES / "drawable-xxxhdpi/splash_icon.png", optimize=True)

# Older Android: whole-screen bitmaps shown while the WebView starts.
flat(480, 320, 0.45).save(RES / "drawable/splash.png", optimize=True)
for density, (w, h) in {"mdpi": (320, 480), "hdpi": (480, 800), "xhdpi": (720, 1280),
                        "xxhdpi": (960, 1600), "xxxhdpi": (1280, 1920)}.items():
    flat(w, h, 0.45).save(RES / f"drawable-port-{density}/splash.png", optimize=True)
    flat(h, w, 0.45).save(RES / f"drawable-land-{density}/splash.png", optimize=True)

# iOS aspect-fills the square on a landscape phone (about 46% of its height shows).
if IOS.exists():
    ios = flat(2732, 2732, 0.20)
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        ios.save(IOS / name, optimize=True)
