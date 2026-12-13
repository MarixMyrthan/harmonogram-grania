"""Verify the approved release certificate and record its SHA-256 digest."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("apk", type=Path)
parser.add_argument("--apksigner", required=True)
args = parser.parse_args()
expected = os.environ.get("EXPECTED_SIGNER_SHA256", "").strip().replace(":", "").lower()
if not re.fullmatch(r"[a-f0-9]{64}", expected):
    raise SystemExit("Set the approved certificate digest in ANDROID_SIGNER_SHA256 before signing.")
output = subprocess.check_output(
    [args.apksigner, "verify", "--verbose", "--print-certs", str(args.apk)], text=True
)
digests = re.findall(r"^Signer #\d+ certificate SHA-256 digest:\s*([a-fA-F0-9]{64})\s*$", output, re.M)
if len(digests) != 1 or digests[0].lower() != expected:
    raise SystemExit("Unexpected release signing certificate; refusing artifact.")
info_path = args.apk.with_name("BUILD-INFO.json")
info = json.loads(info_path.read_text())
info["signerCertificateSha256"] = expected
info_path.write_text(json.dumps(info, indent=2) + "\n")
print("Approved release signing certificate verified:", expected)
