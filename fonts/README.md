Space Grotesk (weight 650, Latin subset), copied from Google Fonts for portal builds that must not load anything
from outside (GamePix). Licensed under the SIL Open Font License 1.1, see OFL.txt; it ships inside those zips.
The site itself still loads the font from Google Fonts.

- `suit-bold.woff2`: SUIT Bold (sun-typeface/SUIT 2.0.5, SIL Open Font License, see `OFL-SUIT.txt`). Used for Korean letters only (unicode-range), in the phone app; every other character, the ODD BIRDLE title included, stays in Space Grotesk.

- `jost-heavy-digits.woff2`: Jost Heavy (800) cut down to the digits 0-9 (fontTools subset, woff2), from the official repository
  github.com/indestructible-type/Jost (fonts/ttf/Jost-800-Heavy.ttf). SIL Open Font License, see `OFL-Jost.txt`. Used for the
  billiard skin's ball numbers in the phone app (loaded with FontFace in racket-skins.js).
