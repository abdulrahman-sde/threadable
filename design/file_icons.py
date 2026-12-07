import re
root = "/Volumes/Data/code/chat-finder"
css = open(f"{root}/src/styles/globals.css").read()
tones = dict(re.findall(r"--file-(\w+): (oklch\([^)]*\));", css))
ts = open(f"{root}/src/lib/file-types.ts").read()
LABELS = dict(re.findall(r'^\s+(\w+): "([A-Z]+)",', ts, re.M))
groups = [(t, re.findall(r'"([a-z0-9]+)"', exts)) for t, exts in re.findall(r"^\s+(\w+): \[([^\]]*)\],", ts, re.M)]
groups.append(("other", ["exe", "apk", "dmg", ""]))
PAGE = "M8.5 1h10.3c.8 0 1.56.32 2.12.88l6.2 6.2c.56.56.88 1.32.88 2.12V29a6 6 0 0 1-6 6H8.5a6 6 0 0 1-6-6V7a6 6 0 0 1 6-6Z"
import json
GLYPHS = json.loads(re.search(r"const GLYPHS[^=]*= (\{.*?\n\});", open(f"{root}/src/components/ui/file-icon.tsx").read(), re.S).group(1))
def glyph(tone):
    out = []
    for d, kind in GLYPHS[tone]:
        if kind == "f": out.append(f'<path d="{d}" fill="white"/>')
        else: out.append(f'<path d="{d}" fill="none" stroke="white" stroke-width="{1.9 if kind == "s2" else 1.25}" stroke-linecap="round" stroke-linejoin="round"/>')
    return "".join(out)
n = 0
def icon(tone, ext, w):
    global n; n += 1
    label = LABELS.get(ext) or (ext[:4] or "file").upper()
    fs = 3.4 if len(label) > 4 else 3.8 if len(label) > 3 else 4.2
    return f'''<svg viewBox="0 0 30 36" width="{w}" height="{w*1.2:.0f}" style="color:{tones[tone]}"><defs>
<linearGradient id="s{n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="white" stop-opacity=".38"/><stop offset=".55" stop-color="white" stop-opacity=".06"/><stop offset="1" stop-color="black" stop-opacity=".08"/></linearGradient>
<linearGradient id="r{n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="white" stop-opacity=".7"/><stop offset=".5" stop-color="white" stop-opacity=".15"/><stop offset="1" stop-color="white" stop-opacity=".3"/></linearGradient></defs>
<path d="{PAGE}" fill="currentColor"/><path d="{PAGE}" fill="url(#s{n})"/><path d="{PAGE}" fill="none" stroke="url(#r{n})" stroke-width=".7"/>
<path d="M19.5 1.2v5.3a3 3 0 0 0 3 3h5.3" fill="none" stroke="white" stroke-opacity=".55" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
<g fill-opacity=".95">{glyph(tone)}</g>
<rect x="8.5" y="23.6" width="14" height="5.6" rx="2.8" fill="white" fill-opacity=".22"/>
<text x="15.5" y="27.75" text-anchor="middle" font-size="{fs}" font-weight="500" letter-spacing=".04em" fill="white" font-family="Inter,-apple-system,sans-serif">{label}</text></svg>'''
sections = []
for tone, exts in groups:
    cells = "".join(f'<figure>{icon(tone, e, 60)}<figcaption>.{e or "(none)"}</figcaption></figure>' for e in exts)
    sections.append(f'<section><h2>{tone.capitalize()}</h2><div class="row">{cells}</div></section>')
sample = [(t, e[0]) for t, e in groups]
bgs = "".join(f'<div class="strip" style="background:{bg}">' + "".join(icon(t, e, 30) for t, e in sample) + f'<span style="color:{fg}">{name} · real size</span></div>'
              for bg, fg, name in [("#f4f4f5", "#666", "Light"), ("#1c1c1e", "#999", "Dark"), ("oklch(0.50 0.12 250)", "#dde", "On a sent bubble")])
html = f'''<!doctype html><html><head><meta charset="utf-8"><title>Threadable · file icons</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600&display=block" rel="stylesheet"><style>
body{{margin:0;padding:40px;background:#f5f5f4;font:14px/1.4 -apple-system,sans-serif;color:#111}}
h1{{font-size:28px;margin:0 0 4px}} .lead{{color:#666;margin:0 0 24px}}
section{{background:#fff;border:1px solid #e5e5e5;border-radius:16px;padding:18px 20px;margin-bottom:14px}}
h2{{font-size:16px;margin:0 0 12px}} .row{{display:flex;flex-wrap:wrap;gap:18px}}
figure{{margin:0;text-align:center;width:64px}} figcaption{{font-size:11px;color:#888;margin-top:4px}}
.strip{{display:flex;align-items:center;gap:16px;padding:16px 20px;border-radius:14px;margin-bottom:10px}} .strip span{{margin-left:auto;font-size:12px}}
</style></head><body><h1>File icons</h1><p class="lead">Every extension the app knows, grouped by colour. Unknown types use grey with their own extension.</p>
{bgs}{"".join(sections)}</body></html>'''
open(f"{root}/design/file-icons.html", "w").write(html)
print(sum(len(e) for _, e in groups), "icons")
