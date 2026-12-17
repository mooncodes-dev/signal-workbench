"""Verify the packaged preview and two fresh local production-style builds.

Run from the unpacked project root: python evidence/checkdist.py
Requires Node.js and Python 3.10+. Never contacts the example origin.
The site's existing dist is read only; production builds go to a temporary folder.
"""
import hashlib
import http.client
from html.parser import HTMLParser
import json
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree


class Page(HTMLParser):
    """Collect static tags, structured data and HTML text outside scripts."""
    def __init__(self):
        super().__init__()
        self.tags = []
        self.jsonlds = []
        self.block = None
        self.text = []

    def handle_starttag(self, name, items):
        self.tags.append((name, dict(items)))
        if name in ("script", "style"):
            self.block = name
            if name == "script" and dict(items).get("type") == "application/ld+json":
                self.block = "schema"

    def handle_data(self, data):
        if self.block == "schema":
            self.jsonlds.append(json.loads(data))
        if not self.block and data.strip():
            self.text.append(data.strip())

    def handle_endtag(self, name):
        if name in ("script", "style"):
            self.block = None

    def find(self, tag, **items):
        return [
            attrs for name, attrs in self.tags
            if name == tag and all(attrs.get(k) == value for k, value in items.items())
        ]


def tree(directory):
    return {
        str(p.relative_to(directory)): hashlib.sha256(p.read_bytes()).hexdigest()
        for p in sorted(directory.rglob("*")) if p.is_file()
    }


def request(port, path):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        connection.request("GET", path)
        response = connection.getresponse()
        assert response.status == 200, (response.status, path)
        return response.getheader("Content-Type", ""), response.read()
    finally:
        connection.close()


def assert_assets(origin, mount, port):
    mime, landing = request(port, mount)
    assert "text/html" in mime, mime
    page = Page()
    page.feed(landing.decode())
    page.close()
    assert len(page.find("h1")) == 1
    assert page.find("table") and page.find("h2") and page.find("h3")
    assert b"SIGNAL_HEAD" not in landing and b"SIGNAL_GUIDE" not in landing
    assert len("".join(page.text)) > 450
    assert page.find("title") and page.find("meta", name="description")
    assert any("connect-src 'none'" in tag.get("content", "") for tag in page.find("meta"))
    indexing = [tag["content"] for tag in page.find("meta", name="robots")]
    if origin:
        canon = page.find("link", rel="canonical")
        assert len(canon) == 1 and canon[0]["href"] == origin, (canon, origin)
        assert page.find("meta", property="og:url")[0]["content"] == origin
        share = page.find("meta", property="og:image")[0]["content"]
        assert share.startswith(origin) and request(port, urlsplit(share).path)[0] == "image/png"
        assert all("noindex" not in tag for tag in indexing)
        schema = json.dumps(page.jsonlds)
        assert all(t in schema for t in ["SoftwareApplication", "FAQPage", "Organization", "HowTo"])
    else:
        assert any("noindex" in tag for tag in indexing)
        assert not page.find("link", rel="canonical")
        assert b"Disallow: /" in request(port, mount + "robots.txt")[1]
    count = 0
    for tag, attrs in page.tags:
        ref = attrs.get("src")
        if tag == "link" and attrs.get("rel") in ("stylesheet", "icon", "preload", "modulepreload"):
            ref = attrs.get("href")
        if not ref:
            continue
        assert not ref.startswith(("//", "http:", "https:")), ref
        path = urlsplit(urljoin(f"http://127.0.0.1:{port}" + mount, ref)).path
        assert path.startswith(mount), path
        mime, body = request(port, path)
        if ".mjs" in path:
            assert "javascript" in mime, (mime, path)
        if ".css" in path:
            assert "text/css" in mime, (mime, path)
        assert body
        count += 1
    assert count >= 2
    for file in ("analyze.mjs", "generate.mjs", "zip.mjs"):
        mime, body = request(port, mount + file)
        assert "javascript" in mime and len(body) > 200, (mime, file)
    if origin:
        for file in ("llms.txt", "llms-full.txt", "sitemap.xml", "robots.txt"):
            mime, body = request(port, mount + file)
            if file != "robots.txt":
                assert origin.encode() in body, (file, origin, body[:150])
            if file == "sitemap.xml":
                ElementTree.fromstring(body)
            if file == "robots.txt":
                for agent in ("GPTBot", "ClaudeBot", "PerplexityBot"):
                    assert f"User-agent: {agent}\nAllow: {mount}".encode() in body
    print(f"validated {origin or 'noindex preview'}; {count} assets; "
          f"{len(''.join(page.text))} static text chars; {len(page.jsonlds)} JSON-LD scripts")


def run_server(directory, mount, origin):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = subprocess.Popen([
        "node", "scripts/serve.mjs", "--dir", str(directory), "--mount", mount, "--port", str(port)
    ], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        deadline = time.time() + 5
        while time.time() < deadline:
            if server.poll() is not None:
                raise AssertionError(server.stdout.read().decode())
            try:
                with socket.create_connection(("127.0.0.1", port), timeout=.25):
                    break
            except OSError:
                time.sleep(.02)
        assert_assets(origin, mount, port)
    finally:
        server.terminate()
        try:
            server.wait(timeout=2)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()


def main():
    if not __debug__:
        raise RuntimeError("Please run without the -O flag.")
    with tempfile.TemporaryDirectory() as temp:
        reference = Path(temp) / "preview"
        subprocess.run(["node", "scripts/build.mjs", "--preview", "--out", str(reference)], check=True)
        expected = tree(reference)
        assert tree(Path("dist")) == expected, "dist differs from a fresh noindex preview"
        print("packaged dist exactly matches rebuild:", len(expected), "files")
        run_server(Path("dist"), "/", None)
        for index, mount in enumerate(["/", "/example-repo/"]):
            dest = Path(temp) / f"site {index}"
            origin = "https://writer.example" + mount
            subprocess.run([
                "node", "scripts/build.mjs", "--base-url", origin, "--out", str(dest)
            ], check=True)
            run_server(dest, mount, origin)
    print("SUCCESS")


if __name__ == "__main__":
    main()
