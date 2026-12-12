import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
font_path, out_dir = sys.argv[1], sys.argv[2]
f = instantiateVariableFont(TTFont(font_path), {"wght": 900})
upm = f["head"].unitsPerEm; cmap = f.getBestCmap(); gs = f.getGlyphSet(); hmtx = f["hmtx"]
TEXT, SIZE, TRACK = "lokalsi", 58, -0.01
s = SIZE / upm
def text_path(x0, baseline):
    pen = SVGPathPen(gs); x = x0
    for ch in TEXT:
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x, baseline)))
        x += hmtx[g][0] * s + TRACK * SIZE
    return pen.getCommands(), x - TRACK * SIZE
# measure ascender of 'l' for vertical centring
from fontTools.pens.boundsPen import BoundsPen
bp = BoundsPen(gs); gs[cmap[ord('l')]].draw(bp); top = bp.bounds[3] * s
PIN='M32 4C20.4 4 11 13.4 11 25c0 15.5 21 35 21 35s21-19.5 21-35C53 13.4 43.6 4 32 4z'
c=lambda cx,cy,r:f'M{cx-r} {cy}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0z'
AL='M19 29Q26.54 37.12 34.08 35.82'; AR='M45 29Q37.46 37.12 29.92 35.82'
def mark(pin,p1,p2):
    return (f'<path d="{PIN}" fill="{pin}"/><path d="{c(25,19,4.5)}" fill="{p1}"/><path d="{c(39,19,4.5)}" fill="{p2}"/>'
            f'<g fill="none" stroke-linecap="round"><path d="{AL}" stroke="{p1}" stroke-width="5"/>'
            f'<path d="{AR}" stroke="{pin}" stroke-width="9"/><path d="{AR}" stroke="{p2}" stroke-width="5"/></g>')
baseline = round(32 + top / 2, 2)
d, end = text_path(78, baseline)
W = round(end + 2)
def svg(w, h, body): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" role="img" aria-label="Lokalsi">{body}</svg>\n'
open(f"{out_dir}/lokalsi-lockup.svg","w").write(svg(W,64, mark('#2E7D32','#F8F5F0','#C8E6C9') + f'<path d="{d}" fill="#3E2723"/>'))
open(f"{out_dir}/lokalsi-lockup-on-green.svg","w").write(svg(W,64, mark('#F8F5F0','#2E7D32','#66BB6A') + f'<path d="{d}" fill="#F8F5F0"/>'))
d2, end2 = text_path(0, round(top,2))
open(f"{out_dir}/lokalsi-wordmark.svg","w").write(svg(round(end2+1), round(top + 0.25*SIZE), f'<path d="{d2}" fill="#3E2723"/>'))
print("lockup", W, "x 64, baseline", baseline)
