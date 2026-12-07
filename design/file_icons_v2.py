import re, json
root = "/Volumes/Data/code/chat-finder"
css = open(f"{root}/src/styles/globals.css").read()
tones = dict(re.findall(r"--file-(\w+): (oklch\([^)]*\));", css))
GLYPHS = {
  "pdf": [["M11 12.5h5.5", "s2"], ["M11 15.8h10M11 18.8h10M11 21.8h6.5", "s"]],
  "doc": [["M11.6 21.4l.75-2.9 6.6-6.6a1.55 1.55 0 0 1 2.2 2.2l-6.6 6.6Z", "s"], ["M17.5 13.4l2.1 2.1", "s"]],
  "sheet": [["M12.4 12h7.2a1.6 1.6 0 0 1 1.6 1.6v6.4a1.6 1.6 0 0 1-1.6 1.6h-7.2a1.6 1.6 0 0 1-1.6-1.6v-6.4a1.6 1.6 0 0 1 1.6-1.6Z", "s"], ["M10.8 15.2h10.4M10.8 18.4h10.4M14.3 12v9.6", "s"]],
  "slides": [["M12 11.6h8a1.4 1.4 0 0 1 1.4 1.4v4.6a1.4 1.4 0 0 1-1.4 1.4h-8a1.4 1.4 0 0 1-1.4-1.4v-4.6a1.4 1.4 0 0 1 1.4-1.4Z", "s"], ["M16 19v2.4M13.6 21.6h4.8", "s"], ["M14.9 13.6v3.4l2.9-1.7Z", "f"]],
  "archive": [["M11.5 11.6h9a1 1 0 0 1 1 1v1.2a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-1.2a1 1 0 0 1 1-1Z", "s"], ["M11.4 14.8v5.6a1.4 1.4 0 0 0 1.4 1.4h6.4a1.4 1.4 0 0 0 1.4-1.4v-5.6", "s"], ["M14.6 17.6h2.8", "s"]],
  "text": [["M11 12.5h10M11 15.6h10M11 18.7h10M11 21.8h6", "s"]],
  "code": [["M13.6 13l-3.1 3.5 3.1 3.5M18.4 13l3.1 3.5-3.1 3.5M16.9 12l-1.8 9", "s"]],
  "image": [["M17.9 13.6a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0Z", "f"], ["M10.6 21.6l4-5.4a.7.7 0 0 1 1.1 0l2.3 3 1.5-1.7a.7.7 0 0 1 1.05 0l2.85 4.1Z", "f"]],
  "audio": [["M14.6 19.8V13.1l6-1.4v6.4", "s"], ["M10.9 19.9a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0ZM16.9 18.2a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0-3.8 0Z", "f"]],
  "video": [["M13.8 12.2v8.6a.8.8 0 0 0 1.2.7l6.6-4.3a.8.8 0 0 0 0-1.4L15 11.5a.8.8 0 0 0-1.2.7Z", "f"]],
  "other": []
}
items = [("pdf","PDF"),("doc","DOCX"),("sheet","XLSX"),("slides","PPTX"),("archive","ZIP"),("text","TXT"),("code","JSON"),("image","PNG"),("audio","MP3"),("video","MP4"),("other","FILE")]
PAGE = "M9 1.5h11.2c.66 0 1.3.26 1.77.73l6.8 6.8c.47.47.73 1.1.73 1.77V30a4.5 4.5 0 0 1-4.5 4.5H9A4.5 4.5 0 0 1 4.5 30V6A4.5 4.5 0 0 1 9 1.5Z"
FOLD = "M20.5 1.7v5.8a2.5 2.5 0 0 0 2.5 2.5h5.8"
n = 0
def icon(tone, label, w, dark, glyph=True):
    global n; n += 1
    bg = "#1c1c1e" if dark else "#f4f4f5"
    tint = ".2" if dark else ".13"
    g = ""
    for d, k in GLYPHS[tone]:
        g += (f'<path d="{d}" fill="currentColor"/>' if k == "f" else
              f'<path d="{d}" fill="none" stroke="currentColor" stroke-width="{1.9 if k=="s2" else 1.3}" stroke-linecap="round" stroke-linejoin="round"/>')
    g = f'<g transform="translate(.6 -1)">{g}</g>'
    lw = 6 + 2.7 * len(label)
    return f'''<svg viewBox="0 0 32 36" width="{w}" height="{w*36/32:.0f}" style="color:{tones[tone]}">
<path d="{PAGE}" fill="{bg}"/>
<path d="{PAGE}" fill="currentColor" fill-opacity="{tint}" stroke="currentColor" stroke-opacity=".38" stroke-width=".8"/>
<path d="{FOLD}" fill="currentColor" fill-opacity=".38" stroke="currentColor" stroke-opacity=".38" stroke-width=".8" stroke-linejoin="round"/>
{g}
<rect x="1.2" y="24.4" width="{lw:.2f}" height="6.4" rx="2" fill="currentColor"/>
<text x="{1.2 + lw/2:.2f}" y="28.95" text-anchor="middle" font-size="3.9" font-weight="600" letter-spacing=".05em" fill="white" font-family="Inter,-apple-system,sans-serif">{label}</text></svg>'''
def strip(dark, glyph, w):
    bg = "#1c1c1e" if dark else "#f4f4f5"
    return f'<div class="strip" style="background:{bg}">' + "".join(f'<div class="c">{icon(t,l,w,dark,glyph)}</div>' for t,l in items) + "</div>"
blocks = ""
blocks += strip(False, True, 72) + strip(True, True, 72) + strip(False, True, 34) + strip(True, True, 34)
html = f'''<!doctype html><html><head><meta charset="utf-8"><title>File icons v2</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600&display=block" rel="stylesheet"><style>
body{{margin:0;padding:36px;background:#fafafa;font:14px -apple-system,sans-serif}} h1{{margin:0 0 20px}} h2{{font-size:17px;margin:26px 0 10px}}
.strip{{display:flex;gap:22px;padding:16px 20px;border-radius:14px;margin-bottom:8px;align-items:center}}</style></head>
<body><h1>File icons · new direction</h1>{blocks}</body></html>'''
open(f"{root}/design/file-icons-v2.html","w").write(html)
