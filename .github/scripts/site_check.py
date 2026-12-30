#!/usr/bin/env python3
"""Static portal checks. Public logs contain locations and counts only."""
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib import error, request
from urllib.parse import unquote, urljoin, urlsplit

TRACKED = set(p for p in subprocess.check_output(["git", "ls-files", "-z"]).decode().split("\0") if p)
HTML_FILES = sorted(p for p in TRACKED if p.endswith(".html") and not p.startswith(("vendor/", ".github/")))
SITE_HOST = "ai.thepillarsgroup.com"


class Refs(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name in ("src", "href") and value is not None:
                self.refs.append((tag, name, value.strip(), self.getpos()[0]))


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def refs(path):
    p = Refs()
    p.feed(read(path))
    p.close()
    return p.refs


def dynamic(value):
    return "$" + "{" in value or "{{" in value or "}}" in value


def js():
    files = sorted(p for p in TRACKED if p.startswith("assets/") and p.endswith(".js"))
    failed = 0
    for p in files:
        # Node can print source lines on errors; keep public logs free of source content.
        r = subprocess.run(["node", "--check", p], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        if r.returncode:
            print(f"ERROR: JavaScript syntax check failed: {p}")
            failed += 1
    print(f"JavaScript: {len(files)} files checked, {failed} failed.")
    return 1 if failed or not files else 0


def local_target(p, value):
    """Return a repository path for a local URL, or None for external/ignored URLs."""
    if not value or value.startswith("#") or dynamic(value):
        return None
    u = urlsplit(value)
    if u.scheme in ("http", "https") or (not u.scheme and u.netloc):
        if u.hostname != SITE_HOST:
            return None
    elif u.scheme:
        return None
    path = unquote(u.path)
    if not path:
        return None
    target = os.path.normpath(path.lstrip("/") if path.startswith("/") else os.path.join(os.path.dirname(p), path))
    return "" if target == "." else target


def exists(target):
    if target == ".." or target.startswith("../"):
        return False
    return target in TRACKED or (target + "/index.html" if target else "index.html") in TRACKED


def internal():
    checked = missing = warnings = 0
    for p in HTML_FILES:
        for tag, attr, value, line in refs(p):
            try:
                target = local_target(p, value)
            except ValueError:
                print(f"ERROR: Invalid URL: {p}:{line}")
                missing += 1
                continue
            if target is None:
                continue
            checked += 1
            if not exists(target):
                print(f"ERROR: Missing local reference: {p}:{line} <{tag} {attr}>")
                missing += 1

        # Informational check for literal local files assigned by inline JavaScript.
        for n, line in enumerate(read(p).splitlines(), 1):
            for m in re.finditer(r"""\.(src|href)\s*=\s*(["'])([^"']+)\2""", line):
                value = m.group(3)
                try:
                    target = local_target(p, value)
                except ValueError:
                    continue
                if target and re.search(r"\.(?:js|css|json|png|jpg|jpeg|svg|webp|html)$", target, re.I):
                    if not exists(target):
                        print(f"WARNING: Dynamic reference points to a missing file: {p}:{n}")
                        warnings += 1

    print(f"Internal references: {len(HTML_FILES)} HTML files, {checked} checked, {missing} missing; "
          f"{warnings} dynamic warnings.")
    return 1 if missing else 0


def excluded(url):
    try:
        u = urlsplit(url)
        host = (u.hostname or "").lower().rstrip(".")
        credentials = u.username or u.password
    except ValueError:
        return True
    if u.scheme not in ("http", "https") or not host or credentials:
        return True
    # Never contact the backend, including through redirects.
    if "supabase" in url.lower():
        return True
    if host in ("wa.me", "api.whatsapp.com", "web.whatsapp.com", "chat.whatsapp.com", "localhost", "127.0.0.1", "::1"):
        return True
    return bool(re.search(r"""[{}$<>'"\s\\]""", url))


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def probe(url, method):
    opener = request.build_opener(NoRedirect())
    current = url
    for _ in range(6):
        if excluded(current):
            return "skipped"
        req = request.Request(current, method=method, headers={"User-Agent": "Mozilla/5.0 (compatible; SiteLinkCheck/1.0)"})
        try:
            with opener.open(req, timeout=12) as r:
                return str(r.status)
        except error.HTTPError as e:
            code = e.code
            location = e.headers.get("Location") if e.headers else None
            e.close()
            if code in (301, 302, 303, 307, 308) and location:
                current = urljoin(current, location)
                continue
            return str(code)
        except (error.URLError, TimeoutError, OSError, ValueError):
            return "unreachable"
    return "too many redirects"


def check_external(url):
    status = probe(url, "HEAD")
    if status == "skipped" or (status.isdigit() and 200 <= int(status) < 400):
        return status
    return probe(url, "GET")


def external():
    found = {}

    def add(url, location):
        url = url.strip()
        if url.startswith("//"):
            url = "https:" + url
        if not url.startswith(("http://", "https://")) or excluded(url):
            return
        if urlsplit(url).hostname == SITE_HOST:
            return
        found.setdefault(url.split("#", 1)[0], location)

    for p in HTML_FILES:
        for tag, attr, value, line in refs(p):
            add(value, f"{p}:{line}")

    # Most reference links in this portal are rendered by first-party scripts.
    for p in sorted(TRACKED):
        if not p.endswith((".js", ".css", ".webmanifest")):
            continue
        if p.startswith(("vendor/", ".github/")) or p in ("config.js", "meeting-qr.js", "meeting-qr-reader.js"):
            continue
        for n, line in enumerate(read(p).splitlines(), 1):
            for m in re.finditer(r"""["']((?:https?:)?//[^"'\s]+)["']""", line):
                add(m.group(1), f"{p}:{n}")

    items = list(found.items())
    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(lambda item: check_external(item[0]), items))
    warnings = skipped = 0
    for (_, location), status in zip(items, statuses):
        if status == "skipped":
            skipped += 1
        elif not (status.isdigit() and 200 <= int(status) < 400):
            print(f"WARNING: External link needs review: {location} (status: {status})")
            warnings += 1
    print(f"External links: {len(items)} found, {skipped} skipped, {warnings} warnings.")
    return 0


if __name__ == "__main__":
    try:
        result = {"js": js, "internal": internal, "external": external}[sys.argv[1]]()
    except Exception as e:
        print(f"ERROR: Check could not complete ({type(e).__name__}).")
        result = 1
    sys.exit(result)
