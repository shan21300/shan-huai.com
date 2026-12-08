"""Export project pages from index.html as standalone HTML files you can send to people.

    python3 .claude/export-projects.py            # the projects in /hidden-projects.js
    python3 .claude/export-projects.py proj-sub   # or any section ids

Writes exports/<folder>/<Name>.html + exports/<folder>/assets/ (every image, CSS file the
pages use) and a .zip of the folder next to it. Each page is the project's own <section>
from index.html, with the site's styles and the scripts that page needs (video streaming,
floating section nav, fade-ins, LLP reels). Videos still stream from Cloudflare Stream and
fonts from Google Fonts, so viewing needs an internet connection; everything else is local.
exports/ is git-excluded and in .assetsignore, so it is never committed or deployed.
"""
import os
import re
import shutil
import sys
from urllib.parse import unquote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "exports")
FOLDER = "Shan-Huai Chiang - Local Remote projects"
SITE = "https://shan-huai.com"

# section id -> (file name, page title)
NAMES = {
    "proj-sub": ("SUB", "SUB"),
    "proj-heysong": ("HeySong Sarsaparilla", "黑松沙士 HeySong Sarsaparilla"),
    "proj-frometo": ("FROMETO", "FROMETO"),
    "proj-hippogarage": ("Hippo Garage", "Hippo Garage"),
    "proj-locallocalpark": ("Local Local Park", "Local Local Park"),
}


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def section(html, sid):
    m = re.search(r'<section class="page[^"]*" id="%s">' % re.escape(sid), html)
    if not m:
        sys.exit("no <section id=%s> in index.html" % sid)
    depth, i = 0, m.start()
    for t in re.finditer(r"<(/?)section\b[^>]*>", html[m.start():]):
        depth += -1 if t.group(1) else 1
        if depth == 0:
            return html[m.start(): m.start() + t.end()]
    sys.exit("unclosed section " + sid)


def script_block(html, marker):
    # only the scripts after </main>: the same banners also appear as comments in the CSS
    i = html.index(marker, html.index("</main>"))
    a = html.rindex("<script>", 0, i)
    b = html.index("</script>", i) + len("</script>")
    return html[a:b]


def between(html, start, end_marker):
    a = html.index(start)
    b = html.index(end_marker, a)
    b = html.index("\n", b) + 1
    return html[a:b]


def main(ids):
    html = read("index.html")
    head = html[: html.index("\n<body>")]   # the real tag: "<body>" also appears in CSS comments
    styles = "\n".join(re.findall(r"<style>.*?</style>", head, re.S))
    fonts = re.search(r'<link href="https://fonts\.googleapis\.com/css2[^"]+" rel="stylesheet" ?/>', head).group(0)

    # Stream videos into <video data-stream> once visible (same code as the site).
    stream_js = (
        "<script>\n(function(){\n"
        + between(html, "  function hsStream(video, id){", "  window._hsStream = hsStream;")
        + between(html, "  var galleryVideoIO =", "  if(galleryVideoIO){")
        + "})();\n</script>"
    )
    helpers_js = script_block(html, "Embedded players (Cloudflare Stream")
    snav_js = script_block(html, "Floating section nav (.rz-snav)")
    llp_js = script_block(html, "===== LLP REELS")

    out = os.path.join(OUT, FOLDER)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(os.path.join(out, "assets"))
    shutil.copy(os.path.join(ROOT, "shared.css"), os.path.join(out, "assets", "shared.css"))

    files = []
    for sid in ids:
        name, title = NAMES.get(sid, (sid, sid))
        sec = section(html, sid)
        sec = sec.replace('class="page proj-detail', 'class="page is-active proj-detail', 1)
        # the "← Projects" back button only makes sense inside the site
        sec = re.sub(r'\s*<div class="proj-detail-section hs-nav-row">\s*<button class="back"[^>]*>.*?</button>\s*</div>', "", sec, flags=re.S)
        scripts = [stream_js, helpers_js, snav_js] + ([llp_js] if sid == "proj-locallocalpark" else [])
        page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="robots" content="noindex" />
<title>{title} — Shan-Huai Chiang</title>
<link rel="icon" type="image/png" href="/images/system/favicon.png" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
{fonts}
<script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
<link rel="stylesheet" href="assets/shared.css" />
{styles}
<style>
  /* standalone export: no site header/menu, so the page starts at the hero */
  body{{background:var(--ink)}}
</style>
</head>
<body>
  <main>
{sec}
  </main>
{chr(10).join(scripts)}
</body>
</html>
"""
        # root-relative site paths -> the local assets folder; other site links -> the live site
        page = re.sub(r"(?<![\w.:/-])/images/", "assets/images/", page)
        page = re.sub(r'(href=")/(?!/)', r"\1" + SITE + "/", page)
        with open(os.path.join(out, name + ".html"), "w", encoding="utf-8") as f:
            f.write(page)
        files.append(page)

    # copy every image the pages (and the CSS) reference
    css = read("shared.css")
    refs = set()
    for text in files + [css.replace("/images/", "assets/images/")]:
        for m in re.finditer(r"assets/(images/[^\"'()\s,]+(?: [^\"'()\s,]+\.(?:png|jpe?g|webp|avif|gif|svg))?)", text):
            refs.add(m.group(1))
    missing = []
    for r in sorted(refs):
        src = os.path.join(ROOT, r)
        if not os.path.isfile(src):
            src = os.path.join(ROOT, unquote(r))
        if not os.path.isfile(src):
            missing.append(r)
            continue
        dst = os.path.join(out, "assets", os.path.relpath(src, ROOT))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
    # shared.css sits in assets/, so its /images/ urls become images/ (relative to itself)
    p = os.path.join(out, "assets", "shared.css")
    with open(p, encoding="utf-8") as f:
        c = f.read()
    with open(p, "w", encoding="utf-8") as f:
        f.write(re.sub(r"(?<![\w.:/-])/images/", "images/", c))

    zip_path = shutil.make_archive(out, "zip", OUT, FOLDER)
    print("wrote", out)
    print("zip  ", zip_path)
    if missing:
        print("not found (skipped):", *missing, sep="\n  ")


if __name__ == "__main__":
    ids = sys.argv[1:]
    if not ids:
        src = read("hidden-projects.js")
        ids = re.findall(r'^\s*"(proj-[^"]+)"\s*:', src, re.M)
    main(ids)
