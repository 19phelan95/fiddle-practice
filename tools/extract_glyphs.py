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
