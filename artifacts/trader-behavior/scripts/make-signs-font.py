"""Makes src/assets/tb-signs.woff: the Saudi riyal (U+20C1) and UAE dirham (U+20C3) signs.

Both signs are new, so most computers have no font that shows them. The outlines are the ones the Saudi and
Emirati central banks published for everyone's use. Needs `pip install fonttools`; run it again only to change a sign.
"""
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

RIYAL = ("M699.62,1113.02c-20.06,44.48-33.32,92.75-38.4,143.37l424.51-90.24c20.06-44.47,33.31-92.75,38.4-143.37l-424.51,90.24Z"
         "M1085.73,895.8c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.33v-135.2l292.27-62.11c20.06-44.47,33.32-92.75,38.4-143.37l-330.68,70.27V66.13"
         "c-50.67,28.45-95.67,66.32-132.25,110.99v403.35l-132.25,28.11V0c-50.67,28.44-95.67,66.32-132.25,110.99v525.69l-295.91,62.88"
         "c-20.06,44.47-33.33,92.75-38.42,143.37l334.33-71.05v170.26l-358.3,76.14c-20.06,44.47-33.32,92.75-38.4,143.37l375.04-79.7"
         "c30.53-6.35,56.77-24.4,73.83-49.24l68.78-101.97c7.14-10.55,11.3-23.27,11.3-36.97v-149.98l132.25-28.11v270.4l424.53-90.28Z")
DIRHAM = ("M342.14,140.96l2.7,2.54v-7.72c0-17-11.92-30.84-26.56-30.84h-23.41C278.49,36.7,222.69,0,139.68,0h-109.71c0,0,15.03,12.63,15.03,52.4v52.58"
          "h-27.68c-5.38,0-10.43-2.08-14.61-6.01l-2.7-2.54v7.72c0,17.01,11.92,30.84,26.56,30.84h18.44v29.99h-27.68c-5.38,0-10.43-2.07-14.61-6.01l-2.7-2.54v7.71"
          "c0,17,11.92,30.82,26.56,30.82h18.44v54.89c0,38.65-15.03,50.06-15.03,50.06h109.71c85.62,0,139.64-36.96,155.38-104.98h32.46c5.38,0,10.43,2.07,14.61,6l2.7,2.54v-7.71"
          "c0-17-11.92-30.83-26.56-30.83h-18.9c.32-4.88.49-9.87.49-15s-.18-10.11-.51-14.99h28.17c5.37,0,10.43,2.07,14.61,6.01Z"
          "M89.96,15.01h45.86c61.7,0,97.44,27.33,108.1,89.94l-153.96.02V15.01Z"
          "M136.21,284.93h-46.26v-89.98l153.87-.02c-9.97,56.66-42.07,88.38-107.61,90Z"
          "M247.34,149.96c0,5.13-.11,10.13-.34,14.99l-157.04.02v-29.99l157.05-.02c.22,4.84.33,9.83.33,15Z")
EM, TALL, SIDE = 1000, 725, 35  # as tall as the site's digits


def glyph(path: str, height: float, width: float, tall: int = TALL):
    k, pen = tall / height, TTGlyphPen(None)
    parse_path(path, TransformPen(Cu2QuPen(pen, 0.6), (k, 0, 0, -k, SIDE, tall)))
    return pen.glyph(), round(width * k) + 2 * SIDE


riyal, dirham = glyph(RIYAL, 1256.39, 1124.14, 760), glyph(DIRHAM, 299.91, 344.84)
empty = TTGlyphPen(None).glyph()
font = FontBuilder(EM, isTTF=True)
font.setupGlyphOrder([".notdef", "riyal", "dirham"])
font.setupCharacterMap({0x20C1: "riyal", 0x20C3: "dirham"})
font.setupGlyf({".notdef": empty, "riyal": riyal[0], "dirham": dirham[0]})
font.setupHorizontalMetrics({".notdef": (500, 0), "riyal": (riyal[1], SIDE), "dirham": (dirham[1], SIDE)})
font.setupHorizontalHeader(ascent=1069, descent=-293)
font.setupNameTable({"familyName": "TB Signs", "styleName": "Regular"})
font.setupOS2(sTypoAscender=1069, sTypoDescender=-293, usWinAscent=1069, usWinDescent=293)
font.setupPost()
font.font.flavor = "woff"
out = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parents[1] / "src/assets/tb-signs.woff"
font.save(out)
print(out.name, out.stat().st_size, "bytes")
