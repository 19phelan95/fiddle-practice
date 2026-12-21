"""Extract a handful of SMuFL glyph outlines from Bravura (SIL OFL 1.1) as SVG paths.

Usage: python3 -I extract_glyphs.py /path/to/bravura.otf /path/to/out/glyphs.js
"""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

WANT = {
    "gClef": 0xE050,
    "flat": 0xE260,
    "natural": 0xE261,
    "sharp": 0xE262,
    "downBow": 0xE610,
    "upBow": 0xE612,
    "headBlack": 0xE0A4,
    "headHalf": 0xE0A3,
    "headWhole": 0xE0A2,
    "flag8Up": 0xE240,
    "flag8Down": 0xE241,
    "flag16Up": 0xE242,
    "flag16Down": 0xE243,
    "flag32Up": 0xE244,
    "flag32Down": 0xE245,
    "restWhole": 0xE4E3,
    "restHalf": 0xE4E4,
    "restQuarter": 0xE4E5,
    "rest8": 0xE4E6,
    "rest16": 0xE4E7,
    "rest32": 0xE4E8,
    "dot": 0xE1E7,
    "timeCommon": 0xE08A,
    "timeCut": 0xE08B,
    **{"time%d" % i: 0xE080 + i for i in range(10)},
}


def main(font_path, out_path):
    font = TTFont(font_path)
    cmap = font.getBestCmap()
    glyph_set = font.getGlyphSet()
    upm = font["head"].unitsPerEm
    lines = [
        "'use strict';",
        "// Glyph outlines from Bravura, Copyright (c) Steinberg Media Technologies GmbH,",
        "// licensed under the SIL Open Font License 1.1. Font units: %d per em, 4 staff spaces per em, y up." % upm,
        "const GLYPHS = {",
    ]
    for name, cp in WANT.items():
        gname = cmap[cp]
        pen = SVGPathPen(glyph_set, ntos=lambda v: str(int(round(v))))
        glyph_set[gname].draw(pen)
        bp = BoundsPen(glyph_set)
        glyph_set[gname].draw(bp)
        b = [int(round(v)) for v in bp.bounds]
        lines.append("  %s: { d: '%s', box: [%d, %d, %d, %d] }," % (name, pen.getCommands(), *b))
        print(name, gname, "bounds", b, "len", len(pen.getCommands()))
    lines.append("};")
    lines.append("const GLYPH_UPM = %d;" % upm)
    with open(out_path, "w") as f:
        f.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
