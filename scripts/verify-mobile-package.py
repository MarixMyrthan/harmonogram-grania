"""Verify native archive identity, version and embedded web app."""
import argparse
import hashlib
import json
from pathlib import Path
import plistlib
import re
import subprocess
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument("platform", choices=("android", "ios"))
parser.add_argument("archive", type=Path)
parser.add_argument("number", type=int)
parser.add_argument("--aapt")
args = parser.parse_args()
config = json.loads(Path("capacitor.config.json").read_text())
version = f"0.1.{args.number}"
build = str(1000 + args.number)

def require(condition, message):
    if not condition:
        raise SystemExit(message)

with zipfile.ZipFile(args.archive) as z:
    require(z.testzip() is None, "Archive CRC verification failed")
    names = set(z.namelist())
    if args.platform == "android":
        require("AndroidManifest.xml" in names and "classes.dex" in names, "Incomplete APK")
        require("assets/public/index.html" in names, "Missing Android web application")
        require(args.aapt, "Android verification requires aapt")
        badging = subprocess.check_output([args.aapt, "dump", "badging", str(args.archive)], text=True)
        match = re.search(r"^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'", badging, re.M)
        require(match and match.groups() == (config["appId"], build, version), "Android identity/version mismatch")
    else:
        prefix = "Payload/App.app/"
        require(prefix + "Info.plist" in names and prefix + "public/index.html" in names, "Incomplete iOS application")
        info = plistlib.loads(z.read(prefix + "Info.plist"))
        require(info.get("CFBundleIdentifier") == config["appId"], "iOS bundle identifier mismatch")
        require(str(info.get("CFBundleShortVersionString")) == version, "iOS marketing version mismatch")
        require(str(info.get("CFBundleVersion")) == build, "iOS build number mismatch")
        require(prefix + info.get("CFBundleExecutable", "") in names, "Missing iOS executable")
        require(bool(info.get("NSFaceIDUsageDescription")), "Missing Face ID usage description")
        require(not any(name.startswith(prefix + "PlugIns/") and ".appex/" in name for name in names), "Unexpected iOS app extension")

digest = hashlib.sha256()
with args.archive.open("rb") as file:
    for block in iter(lambda: file.read(1024 * 1024), b""):
        digest.update(block)
metadata = {
    "platform": args.platform, "applicationId": config["appId"],
    "variant": "standard" if args.platform == "ios" else "android",
    "version": version, "build": build,
    "commit": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
    "archive": args.archive.name, "bytes": args.archive.stat().st_size,
    "sha256": digest.hexdigest(),
}
args.archive.with_name("BUILD-INFO.json").write_text(json.dumps(metadata, indent=2) + "\n")
print(json.dumps(metadata, indent=2))
