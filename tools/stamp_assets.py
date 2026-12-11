"""Add ?v=<content hash> to i18n.js / app.js / style.css links in docs/index.html.

GitHub Pages caches files for 10 minutes; without this a browser can pair a new
index.html with an old app.js. Run before every commit that touches docs/.
"""
import hashlib, os, re, sys

DOCS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")
index = os.path.join(DOCS, "index.html")
html = open(index, encoding="utf-8").read()
for name in ("i18n.js", "app.js", "style.css"):
    digest = hashlib.sha1(open(os.path.join(DOCS, name), "rb").read()).hexdigest()[:10]
    html, n = re.subn(r'(["\'])%s(\?v=[0-9a-f]+)?\1' % re.escape(name), r"\g<1>%s?v=%s\g<1>" % (name, digest), html)
    if n != 1:
        sys.exit("expected exactly one reference to %s in index.html, found %d" % (name, n))
    print(name, digest)
open(index, "w", encoding="utf-8", newline="\n").write(html)
