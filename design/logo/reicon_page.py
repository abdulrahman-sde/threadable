import os, re, subprocess
P = os.path.realpath("../../node_modules/reicon-react")
def fpaths(n):
    src = open(f"{P}/icons/{n}.js").read()
    return re.findall(r'<path d="([^"]+)"', re.search(r"F: `(.*?)`", src, re.S).group(1))
LC, KNOCK = (18.76, 18.63), 5.3
lens_ring = fpaths("SmsSearch")[1] + f"M{LC[0]-2.25} {LC[1]}a2.25 2.25 0 1 0 4.5 0a2.25 2.25 0 1 0 -4.5 0Z"
back = fpaths("Messages3")[0]
cx, cy, rx, ry = 7.5, 15.22, 5.5, 5.13
ellipse = f"M{cx-rx} {cy}a{rx} {ry} 0 1 0 {2*rx} 0a{rx} {ry} 0 1 0 {-2*rx} 0Z"
tail = "M3.9 17.9C4.25 19.55 3.95 20.95 2.85 21.9C4.95 22.2 6.85 21.45 8.05 20.05C6.35 19.95 4.95 19.2 3.9 17.9Z"
dots = "".join(f"M{x-0.78} {cy}a.78 .78 0 1 0 1.56 0a.78 .78 0 1 0 -1.56 0Z" for x in (5.0, 7.5, 10.0))
lines = "M4.75 14.05H10.25a.75 .75 0 0 1 0 1.5H4.75a.75 .75 0 0 1 0-1.5ZM4.75 16.55H8.25a.75 .75 0 0 1 0 1.5H4.75a.75 .75 0 0 1 0-1.5Z"
OPTIONS = {
    "Original front bubble": (fpaths("Messages3"), lens_ring),
    "Curled tail": ([back, ellipse, tail], lens_ring),
    "Curled tail + typing dots": ([back, ellipse + dots, tail], lens_ring),
    "Curled tail + text lines": ([back, ellipse + lines, tail], lens_ring),
}

STYLES = {
    "Blue": dict(bg=("#5aa2f2", "#1f55b0"), ink=("#ffffff", "#e2ecfb"), lens=("#ffffff", "#e2ecfb"), sh=".25"),
    "Light": dict(bg=("#ffffff", "#e8edf5"), ink=("#7db8f5", "#3f86e6"), lens=("#4a7ff0", "#1f4fc8"), sh=".14"),
}
def tile(base, lens, st, uid, size):
    s = 0.6 * 824 / 20.7
    cx = cy = 12.35
    body = "".join(f'<path d="{d}" fill-rule="evenodd"/>' for d in base)
    mask, mask_attr, lens_svg = "", "", ""
    if lens:
        mask = (f'<mask id="m{uid}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">'
                f'<rect width="24" height="24" fill="#fff"/><circle cx="{LC[0]}" cy="{LC[1]}" r="{KNOCK}" fill="#000"/></mask>')
        mask_attr = f' mask="url(#m{uid})"'
        lens_svg = f'<path d="{lens}" fill="url(#l{uid})" fill-rule="evenodd"/>'
    art = f'<g fill="url(#i{uid})"{mask_attr}>{body}</g>{lens_svg}'
    return f'''<svg viewBox="0 0 1024 1024" width="{size}" height="{size}"><defs>{mask}
<linearGradient id="bg{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{st['bg'][0]}"/><stop offset="1" stop-color="{st['bg'][1]}"/></linearGradient>
<linearGradient id="i{uid}" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22.5"><stop offset="0" stop-color="{st['ink'][0]}"/><stop offset="1" stop-color="{st['ink'][1]}"/></linearGradient>
<linearGradient id="l{uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{st['lens'][0]}"/><stop offset="1" stop-color="{st['lens'][1]}"/></linearGradient>
<linearGradient id="hl{uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".4"/><stop offset=".12" stop-color="#fff" stop-opacity="0"/></linearGradient>
<filter id="d{uid}" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur in="SourceAlpha" stdDeviation="0.4"/><feOffset dy="0.45"/>
<feColorMatrix values="0 0 0 0 .02 0 0 0 0 .06 0 0 0 0 .2 0 0 0 {st['sh']} 0" result="d"/><feMerge><feMergeNode in="d"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
<rect x="100" y="100" width="824" height="824" rx="185" fill="url(#bg{uid})"/>
<rect x="101.5" y="101.5" width="821" height="821" rx="183.5" fill="none" stroke="url(#hl{uid})" stroke-width="3"/>
<g transform="translate({512 - s * cx:.1f} {512 - s * cy:.1f}) scale({s:.3f})"><g filter="url(#d{uid})">{art}</g></g></svg>'''
def word(c): return f'<span class="word" style="color:{c}">Threadable</span>'
secs, big = [], []
for i, (name, (base, lens)) in enumerate(OPTIONS.items()):
    rows = []
    for j, (sn, st) in enumerate(STYLES.items()):
        u = f"o{i}{j}"
        rows.append(f'''<div class="grid">
<div class="cell light">{tile(base, lens, st, u+"a", 220)}<small>{sn} tile</small></div>
<div class="cell dark">{tile(base, lens, st, u+"b", 220)}<small>{sn} tile</small></div>
<div class="cell light lock">{tile(base, lens, st, u+"c", 64)}{word("#111")}<small>Tile + name</small></div>
<div class="sizes cell light">{"".join(tile(base, lens, st, f"{u}s{s}", s) for s in (128, 64, 32, 16))}</div></div>''')
        big.append(tile(base, lens, st, u + "big", 300))
    secs.append(f'<section><header><h2>{name}</h2></header>{"".join(rows)}</section>')
html = f'''<!doctype html><html><head><meta charset="utf-8"><title>Threadable logo</title><link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600&display=block" rel="stylesheet"><style>
body{{margin:0;padding:40px;background:#f5f5f4;font:14px/1.4 -apple-system,BlinkMacSystemFont,sans-serif;color:#111}}
h1{{font-size:28px;margin:0 0 4px}} .lead{{color:#666;margin:0 0 32px}}
section{{background:#fff;border:1px solid #e5e5e5;border-radius:20px;padding:24px;margin-bottom:28px}}
header h2{{margin:0 0 14px;font-size:20px}}
.grid{{display:grid;grid-template-columns:1fr 1fr 1fr 1.3fr;gap:12px;margin-bottom:12px}}
.cell{{position:relative;height:270px;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:14px}}
.light{{background:#fafafa;border:1px solid #eee}} .dark{{background:#1c1c1e}}
.cell small{{position:absolute;left:12px;bottom:10px;font-size:11px;color:#999}}
.word{{font:600 30px/1 'Space Grotesk',sans-serif;letter-spacing:-.03em}}
.sizes{{gap:16px}}
</style></head><body><h1>Threadable · logo</h1>
<p class="lead">Chosen: two-bubble mark with lens, Space Grotesk 600 wordmark.</p>{"".join(secs)}</body></html>'''
open("index.html", "w").write(html)
open("renders/big.html", "w").write('<html><body style="margin:0;padding:20px;background:#fafafa;display:grid;grid-template-columns:repeat(2,300px);gap:20px;justify-content:center">' + "".join(big) + "</body></html>")
print("ok")
