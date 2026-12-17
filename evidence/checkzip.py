"""Check the seven downloadable drafts using Python's independent ZIP reader.

Run from the unpacked project root: python evidence/checkzip.py
Requires Node.js and Python 3.10+. All test inputs are fictitious.
"""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZipFile

# Digest of the downloaded browser ZIP for the HTML demo with the default
# preview options. Expected to change if the fixture or generators are edited.
BROWSER_SHA = "226089f549c229c70a523541c3e5a7cd90d6da0fcbd8eaaa4b1cddd69a3ed712"
FILES = {"head.html", "robots.txt", "llms.txt", "llms-full.txt", "schema.jsonld",
         "faq.html", "comparison.html"}
JS = """
import {analyze} from './dist/analyze.mjs';
import {generate} from './dist/generate.mjs';
import {makeZip} from './dist/zip.mjs';
import {samples} from './dist/samples.mjs';
import {rich, md, title, description, url, image, answer, faq, steps, headers} from './tests/fixtures.mjs';
import {writeFileSync} from 'node:fs';
const output = process.argv[1]+'/';
const sample = {format:'html', source:samples.html};
writeFileSync(output+'demo.zip', makeZip(generate(sample, analyze(sample))));
const meta = {format:'meta', source:JSON.stringify({title, description, canonical:url, image}), url, summary:answer};
const docs = [rich, {...rich, format:'markdown', source:md, title, description, image}, meta];
for (const [i, fixture] of docs.entries()) {
  const input = {...fixture, faq, steps, allowSearch:true, allowTraining:false, siteName:'종이정원',
    comparisonHeaders:headers, comparison:[{item:'시작',left:'9,000원',right:'2명'},{item:'표준',left:'17,000원',right:'6명'}]};
  const analysis = analyze(input);
  const generated = generate(input, analysis);
  writeFileSync(output+i+'.json', JSON.stringify({generated, analysis}));
  writeFileSync(output+i+'.zip', makeZip(generated));
}
"""


def main():
    if not __debug__:
        raise RuntimeError("Please run without the -O flag.")
    with tempfile.TemporaryDirectory() as temp:
        folder = Path(temp)
        subprocess.run(["node", "--input-type=module", "-e", JS, temp], check=True)
        received = sha256((folder / "demo.zip").read_bytes()).hexdigest()
        assert received == BROWSER_SHA, "default sample ZIP differs from the browser reference"
        print("default HTML demo: matches archived browser digest", BROWSER_SHA)
        for index, label in enumerate(["HTML", "Markdown", "metadata"]):
            payload = json.loads((folder / f"{index}.json").read_text(encoding="utf-8"))
            generated = payload["generated"]
            assert len(generated) == 7
            expected = {item["name"]: item["content"].encode() for item in generated}
            with ZipFile(folder / f"{index}.zip") as archive:
                assert archive.testzip() is None
                assert len(archive.namelist()) == 7
                assert set(archive.namelist()) == set(expected) == FILES
                for name in archive.namelist():
                    assert archive.read(name) == expected[name]
                    assert archive.getinfo(name).flag_bits & 2048
                assert "종이정원" in archive.read("head.html").decode()
                assert "9,000원" in archive.read("comparison.html").decode()
                assert "종이정원" in archive.read("faq.html").decode()
                schema = json.loads(archive.read("schema.jsonld").decode())
                assert {"HowTo", "FAQPage"} <= {entry["@type"] for entry in schema["@graph"]}
                bots = archive.read("robots.txt").decode()
                assert all(n in bots for n in ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"])
                scores = payload["analysis"]["scores"]
                assert all(k in scores for k in ["seo", "aeo", "geo"])
            print(label, "7/7 files verified (CRC + UTF-8); matched generator bytes; scores:", scores)
    print("SUCCESS")


if __name__ == "__main__":
    main()
