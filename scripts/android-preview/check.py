"""Verify the standalone preview without accessing the network or a real account."""
import sys
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as apk:
    js = apk.read("assets/index.android.bundle")
    for value in ("Open offline preview", "Offline preview - local photos only", "Workspace address"):
        if not any(value.encode(enc) in js for enc in ("utf-8", "utf-16-le")):
            raise SystemExit(f"Preview UI missing from embedded JS: {value}")
    for old in ("legal-metrology-web.vercel.app", "http://127.0.0.1:8000/api/v1"):
        if any(old.encode(enc) in js for enc in ("utf-8", "utf-16-le")):
            raise SystemExit("The bundle still contains a retired API connection.")
    # Release builds shorten filenames, e.g. res/Cj.png. Check the logical
    # Android drawable name and the Metro reference instead of the ZIP path.
    table = apk.read("resources.arsc")
    name = "assets_roundsscanline"
    if not any(name.encode(enc) in table for enc in ("utf-8", "utf-16-le")):
        raise SystemExit("The web logo drawable is missing from Android resources.")
    if b"rounds-scan-line" not in js:
        raise SystemExit("The JS bundle does not reference the web logo.")
    print("Verified embedded app, preview entry point and web logo")
