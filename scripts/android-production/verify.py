"""Verify release inputs on the runner before transferring the unsigned APK."""
import json
import os
import sys
from pathlib import Path
from zipfile import ZipFile

config = json.loads(Path("app.json").read_text())["expo"]
with ZipFile(sys.argv[1]) as archive:
    bundle = archive.read("assets/index.android.bundle")
    resources = archive.read("resources.arsc")
    if os.environ["EXPO_PUBLIC_WEB_API_URL"].encode() not in bundle:
        raise SystemExit("The production workspace is missing")
    if not any(config["version"].encode(enc) in resources for enc in ("utf-8", "utf-16-le")):
        raise SystemExit("The production runtime version is missing")
    if any(s in bundle for s in (b"legal-metrology-web.vercel.app", b"http://127.0.0.1:8000/api/v1")):
        raise SystemExit("An obsolete API origin remains")
    if any(n.startswith("META-INF/") and n.endswith((".RSA", ".DSA", ".EC")) for n in archive.namelist()):
        raise SystemExit("Unexpected embedded signature")
print("Verified embedded production UI, origin and runtime")
