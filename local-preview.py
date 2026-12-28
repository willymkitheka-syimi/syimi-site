"""Local preview for the SYIMI site, behaving like GitHub Pages:
both /floor-lamps and /floor-lamps.html open the page.

How to use: open a terminal IN THE SITE FOLDER (the one with index.html) and run
    python local-preview.py
then open  http://127.0.0.1:5500/   (press Ctrl+C to stop).
VS Code's "Live Server" button cannot open links without .html, so use this instead.
"""
import http.server, os, posixpath, urllib.parse, sys
ROOT = os.getcwd()
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5500

class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = posixpath.normpath(urllib.parse.unquote(path.split('?', 1)[0].split('#', 1)[0]))
        full = os.path.join(ROOT, *[x for x in p.split('/') if x])
        if os.path.isfile(full): return full
        if os.path.isfile(full + '.html'): return full + '.html'
        if os.path.isdir(full) and os.path.isfile(os.path.join(full, 'index.html')): return os.path.join(full, 'index.html')
        return full
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if not os.path.isfile(os.path.join(ROOT, 'index.html')):
    sys.exit('Run this from inside the site folder (the one that contains index.html).')
print(f'Preview running at http://127.0.0.1:{PORT}/  (Ctrl+C to stop)')
http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
