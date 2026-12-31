# Four looks for the scan start screen, as one sheet.  usage: python looks.py OUT.png  (needs cairosvg; not in the app)
import math, sys
import cairosvg

W, H = 320, 180  # a picture on a card
METHODS = [("sketch", "Image to sketch", "A flat part becomes a sketch."), ("relief", "Image to 3D impression", "A carving becomes a raised panel."),
           ("views", "Views to 3D model", "Front and side become a solid."), ("video", "Video to 3D model", "Film a real object all round.")]

def path(pts, close=True):
    return "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + (" Z" if close else "")

BRACKET = [(0, 0), (96, 0), (96, 34), (42, 34), (42, 92), (0, 92)]
HOLES = [(20, 17), (74, 17), (20, 68)]
# a vase's half width down its height
VASE = [(0, 17), (8, 15), (20, 11), (34, 18), (50, 33), (68, 38), (86, 31), (98, 20), (104, 24)]

def vase(cx, top, k=1.0):
    return path([(cx + r * k, top + y * k) for y, r in VASE] + [(cx - r * k, top + y * k) for y, r in reversed(VASE)])

def handle(cx, top, k=1.0):
    return f"M{cx+14*k} {top+16*k} C{cx+58*k} {top+10*k} {cx+58*k} {top+62*k} {cx+33*k} {top+66*k}"

def rosette(cx, cy, r, fill, stroke, lift=0, light="#fff", dark="#000"):
    out = []
    for i in range(8):
        a = i * 45
        petal = f"M0 0 C{r*.34} {-r*.28} {r*.30} {-r*.86} 0 {-r} C{-r*.30} {-r*.86} {-r*.34} {-r*.28} 0 0Z"
        for dx, col, op in ([(lift, dark, .35), (-lift * .6, light, .7)] if lift else []):
            out.append(f'<path transform="translate({cx+dx} {cy+dx}) rotate({a})" d="{petal}" fill="{col}" opacity="{op}"/>')
        out.append(f'<path transform="translate({cx} {cy}) rotate({a})" d="{petal}" fill="{fill}" stroke="{stroke}" stroke-width="1.4"/>')
    if lift:
        out.append(f'<circle cx="{cx+lift}" cy="{cy+lift}" r="{r*.2}" fill="{dark}" opacity=".35"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r*.2}" fill="{fill}" stroke="{stroke}" stroke-width="1.4"/>')
    return "".join(out)

def mug(cx, cy, body, rim, stroke, sw=1.4):
    return (f'<path d="M{cx+30} {cy-22} C{cx+62} {cy-26} {cx+62} {cy+22} {cx+29} {cy+20}" fill="none" stroke="{stroke}" stroke-width="9"/>'
            f'<path d="M{cx+30} {cy-22} C{cx+62} {cy-26} {cx+62} {cy+22} {cx+29} {cy+20}" fill="none" stroke="{body}" stroke-width="6.5"/>'
            f'<path d="M{cx-32} {cy-32} V{cy+32} A32 10 0 0 0 {cx+32} {cy+32} V{cy-32}Z" fill="{body}" stroke="{stroke}" stroke-width="{sw}"/>'
            f'<ellipse cx="{cx}" cy="{cy-32}" rx="32" ry="10" fill="{rim}" stroke="{stroke}" stroke-width="{sw}"/>')

def camera(x, y, col, fill):
    return f'<g transform="translate({x} {y})"><rect x="-15" y="-10" width="22" height="20" rx="4" fill="{fill}" stroke="{col}" stroke-width="2"/><path d="M7 -4 L17 -9 V9 L7 4Z" fill="{fill}" stroke="{col}" stroke-width="2"/></g>'

def arrow(x, y, col):
    return f'<path d="M{x-11} {y} H{x+9} M{x+2} {y-7} L{x+10} {y} L{x+2} {y+7}" fill="none" stroke="{col}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'

def at(x, y, body, k=1.0):
    return f'<g transform="translate({x} {y}) scale({k})">{body}</g>'

# 1: what goes in on the left, what comes out on the right
def before_after(m):
    ink, teal = "#2b2b2d", "#1ab8b3"
    photo = lambda inner, bg="#e9e4dc": f'<rect x="20" y="32" width="112" height="116" rx="8" fill="#fff" stroke="#d1d1d1"/><rect x="27" y="39" width="98" height="92" fill="{bg}"/>{inner}'
    a = arrow(160, 90, teal)
    if m == "sketch":
        left = photo(at(46, 52, f'<path d="{path(BRACKET)}" fill="#6d6f74"/>' + "".join(f'<circle cx="{x}" cy="{y}" r="8" fill="#e9e4dc"/>' for x, y in HOLES), .65))
        right = at(196, 48, f'<path d="{path(BRACKET)}" fill="none" stroke="{teal}" stroke-width="2.5"/>' + "".join(f'<circle cx="{x}" cy="{y}" r="8" fill="none" stroke="{teal}" stroke-width="2.5"/>' for x, y in HOLES)
                   + "".join(f'<circle cx="{x}" cy="{y}" r="3.5" fill="{ink}"/>' for x, y in BRACKET) + f'<path d="M0 106 H96 M0 101 V111 M96 101 V111" stroke="{ink}" stroke-width="1"/>')
    elif m == "relief":
        left = photo(rosette(76, 85, 38, "#8a5a3b", "#5c3921", 1.6), "#a9744f")
        right = '<path d="M192 52 L298 40 V140 L192 128Z" fill="#b98259"/><path d="M298 40 L308 46 V144 L298 140Z" fill="#7d5233"/><path d="M192 128 L298 140 L308 144 L202 133Z" fill="#8f603f"/>' + at(245, 90, rosette(0, 0, 40, "#c8956b", "#8a5a3b", 3.5))
    elif m == "views":
        left = "".join(f'<rect x="{x}" y="{y}" width="62" height="70" rx="6" fill="#fff" stroke="#d1d1d1"/>' for x, y in [(20, 34), (70, 76)]) + \
            f'<path d="{vase(51, 40, .55)}" fill="#6d6f74"/><path d="{vase(94, 82, .55)}" fill="#6d6f74"/><path d="{handle(94, 82, .55)}" fill="none" stroke="#6d6f74" stroke-width="4"/>'
        right = solid_vase(232, 30, 1.15, "#7ac9c6", "#1d6f6c", "#a8e0de")
    else:
        left = photo(mug(70, 88, "#d9d3c7", "#bbb3a4", "#6d6f74") , "#efefef") + '<path d="M27 131 H125" stroke="#2b2b2d"/><circle cx="76" cy="139" r="5" fill="#a85f58"/>'
        right = f'<ellipse cx="244" cy="112" rx="62" ry="22" fill="none" stroke="{teal}" stroke-width="2" stroke-dasharray="4 5"/>' + mug(236, 88, "#7ac9c6", "#4f9f9c", "#1d6f6c") + camera(286, 116, ink, "#fff")
    return "#f7f7f7", left + a + right

def solid_vase(cx, top, k, mid, edge, rim, ident="v"):
    g = f'<defs><linearGradient id="g{ident}{mid[1:]}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{mid}"/><stop offset=".3" stop-color="{rim}"/><stop offset="1" stop-color="{edge}"/></linearGradient></defs>'
    fill = f"url(#g{ident}{mid[1:]})"
    return (g + f'<path d="{handle(cx, top, k)}" fill="none" stroke="{edge}" stroke-width="{8*k}" stroke-linecap="round"/>'
            f'<path d="{vase(cx, top, k)}" fill="{fill}"/><ellipse cx="{cx}" cy="{top}" rx="{17*k}" ry="{4.5*k}" fill="{edge}" stroke="{rim}" stroke-width="2"/>')

# 2: a drawing office
def blueprint(m):
    line, faint, hi = "#eaf6ff", "#4a78a8", "#6fe3df"
    grid = "".join(f'<path d="M{x} 0 V{H}" stroke="{faint}" opacity=".35"/>' for x in range(0, W, 20)) + "".join(f'<path d="M0 {y} H{W}" stroke="{faint}" opacity=".35"/>' for y in range(0, H, 20))
    s = lambda d, c=line, w=1.5, dash="": f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-dasharray="{dash}"/>'
    if m == "sketch":
        body = at(100, 36, s(path(BRACKET), w=2) + "".join(f'<circle cx="{x}" cy="{y}" r="8" fill="none" stroke="{line}" stroke-width="1.5"/>' + s(f"M{x-13} {y} H{x+13} M{x} {y-13} V{y+13}", hi, .8, "5 3") for x, y in HOLES)
                  + s("M0 106 H96 M0 99 V113 M96 99 V113 M110 0 V92 M103 0 H117 M103 92 H117", hi, 1), 1.15)
    elif m == "relief":
        body = s("M70 24 H250 V156 H70Z M80 34 H240 V146 H80Z") + rosette(160, 90, 52, "none", line) + "".join(f'<circle cx="160" cy="90" r="{r}" fill="none" stroke="{hi}" stroke-width=".8" stroke-dasharray="3 4"/>' for r in (30, 60))
    elif m == "views":
        body = s(vase(66, 40), w=1.8) + s(vase(144, 40), w=1.8) + s(handle(144, 40), w=1.8) + s("M10 40 H310 M10 144 H310", hi, .8, "5 4") \
            + s(vase(250, 40), hi, 1.8) + s(handle(250, 40), hi, 1.8) + "".join(f'<ellipse cx="250" cy="{40+y}" rx="{r}" ry="{r*.28}" fill="none" stroke="{hi}" stroke-width=".9"/>' for y, r in VASE[::1])
        body += f'<text x="66" y="164" fill="{line}" font-family="DejaVu Sans Mono" font-size="11" text-anchor="middle">FRONT</text><text x="144" y="164" fill="{line}" font-family="DejaVu Sans Mono" font-size="11" text-anchor="middle">SIDE</text>'
    else:
        body = s("M70 140 L120 108 H236 L252 140Z", faint, 1.5) + mug(160, 90, "#1d4e7e", "#1d4e7e", line) + \
            f'<ellipse cx="160" cy="96" rx="104" ry="40" fill="none" stroke="{hi}" stroke-width="1.5" stroke-dasharray="6 5"/>' + camera(58, 96, line, "#1d4e7e") + camera(262, 96, line, "#1d4e7e") + camera(160, 136, line, "#1d4e7e")
    return "#1d4e7e", grid + body

# 3: one large soft object
def clay(m):
    shadow = lambda x, y, r: f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r*.18}" fill="#000" opacity=".13"/>'
    if m == "sketch":
        side = "".join(at(104, 46 + i, f'<path d="{path(BRACKET)}" fill="#b4602f"/>', 1.15) for i in range(14, 0, -1))
        body = shadow(160, 160, 80) + side + at(104, 46, f'<path d="{path(BRACKET)}" fill="#f0975c"/>' + "".join(f'<circle cx="{x}" cy="{y}" r="8" fill="#a85527"/>' for x, y in HOLES), 1.15)
        return "#fbeadd", body
    if m == "relief":
        body = shadow(166, 162, 90) + '<rect x="96" y="30" width="138" height="132" rx="12" fill="#3f7f62"/><rect x="88" y="22" width="138" height="132" rx="12" fill="#74bd9a"/>' + rosette(157, 88, 52, "#8fd0b0", "#62a886", 5, "#eafff4", "#1f4b37")
        return "#e2f3ea", body
    if m == "views":
        return "#e6ecfb", shadow(166, 166, 62) + solid_vase(156, 26, 1.3, "#8ea2e8", "#4a5ba8", "#cdd8ff", "c")
    body = shadow(168, 142, 66) + at(160, 90, mug(0, 0, "#f2c14e", "#c99a2e", "#c99a2e", 0), 1.4) + '<path d="M62 118 C70 170 250 172 268 112" fill="none" stroke="#b58a24" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"/>' + camera(268, 98, "#6b520f", "#f8dc96")
    return "#fdf3d8", body

# 4: one colour each, big plain shapes
def bold(m):
    bg = {"sketch": "#e8663d", "relief": "#21807d", "views": "#5b5fc7", "video": "#c2477a"}[m]
    w = "#fff"
    s = lambda d, width=7: f'<path d="{d}" fill="none" stroke="{w}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"/>'
    if m == "sketch":
        body = at(105, 38, s(path(BRACKET), 6) + "".join(f'<circle cx="{x}" cy="{y}" r="8" fill="{w}"/>' for x, y in HOLES), 1.15)
    elif m == "relief":
        body = f'<rect x="94" y="24" width="132" height="132" rx="14" fill="none" stroke="{w}" stroke-width="7"/>' + rosette(160, 90, 50, w, bg)
    elif m == "views":
        body = f'<path d="{vase(96, 40)}" fill="{w}" opacity=".55"/><path d="{vase(230, 26, 1.25)}" fill="{w}"/><path d="{handle(230, 26, 1.25)}" fill="none" stroke="{w}" stroke-width="10" stroke-linecap="round"/>' + arrow(164, 90, w)
    else:
        body = mug(154, 92, w, "#f6d7e4", w) + s("M70 70 C40 150 250 180 268 96", 5) + s("M254 106 L269 92 L280 110", 5)
    return bg, body

LOOKS = [("A  Before and after", "Shows what you give and what you get.", before_after), ("B  Blueprint", "A drafting-table feel, the views lined up.", blueprint),
         ("C  Clay", "One soft, solid object for each.", clay), ("D  Bold colour", "A colour for each type, readable when small.", bold)]

def esc(t):
    return t.replace("&", "&amp;")

def text(x, y, t, size, col="#2b2b2d", weight="normal"):
    return f'<text x="{x}" y="{y}" font-family="DejaVu Sans" font-size="{size}" font-weight="{weight}" fill="{col}">{esc(t)}</text>'

sheet, y = [], 20
for name, why, draw in LOOKS:
    sheet.append(text(24, y + 20, name, 22, weight="bold") + text(300, y + 20, why, 15, "#77777a"))
    y += 38
    for i, (m, title, say) in enumerate(METHODS):
        x = 24 + i * (W + 18)
        bg, body = draw(m)
        sheet.append(f'<rect x="{x}" y="{y}" width="{W}" height="{H+66}" rx="14" fill="#fff" stroke="#d1d1d1"/>'
                     f'<clipPath id="c{len(sheet)}"><rect x="{x+8}" y="{y+8}" width="{W-16}" height="{H-8}" rx="10"/></clipPath>'
                     f'<g clip-path="url(#c{len(sheet)})"><g transform="translate({x} {y+4})"><rect x="0" y="0" width="{W}" height="{H}" fill="{bg}"/>{body}</g></g>'
                     + text(x + 14, y + H + 28, title, 17, weight="bold") + text(x + 14, y + H + 50, say, 13, "#77777a"))
    y += H + 66 + 30
total = 24 * 2 + 4 * W + 3 * 18
svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{total}" height="{y}"><rect width="100%" height="100%" fill="#fafafa"/>{"".join(sheet)}</svg>'
cairosvg.svg2png(bytestring=svg.encode(), write_to=sys.argv[1], scale=1.5)
