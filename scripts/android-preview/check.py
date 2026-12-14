"""Verify the standalone preview without accessing the network or a real account."""
import sys
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as apk:
    js = apk.read("assets/index.android.bundle")
    for value in ("Open offline preview", "Offline preview - local photos only"):
        if not any(value.encode(enc) in js for enc in ("utf-8", "utf-16-le")):
            raise SystemExit(f"Preview UI missing from embedded JS: {value}")
    if not any("roundsscanline" in name.replace("_", "") for name in apk.namelist()):
        raise SystemExit("The web logo is missing from Android resources.")
    print("Verified embedded app, preview entry point and web logo")
