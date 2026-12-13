"""Capture the resolved npm dependencies and audit report; fail closed for publication."""
import json
import os
from pathlib import Path
import shutil
import subprocess

out = Path("dependency-report")
out.mkdir(exist_ok=True)
shutil.copyfile("package-lock.json", out / "package-lock.json")
try:
    result = subprocess.run(["npm", "audit", "--omit=dev", "--json"], capture_output=True, text=True, timeout=120)
    report = json.loads(result.stdout)
    if not isinstance(report, dict):
        raise ValueError("Invalid audit response")
except (OSError, ValueError, subprocess.TimeoutExpired) as error:
    report = {"error": type(error).__name__}
(out / "npm-audit.json").write_text(json.dumps(report, indent=2) + "\n")
counts = report.get("metadata", {}).get("vulnerabilities", {})
safe = "error" not in report and all(isinstance(counts.get(k), int) and counts[k] == 0 for k in ("high", "critical"))
print("npm production dependency audit:", counts if counts else "not available")
if not safe:
    print("::warning::Production npm audit has high/critical findings or is unavailable; public release will be blocked.")
with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as file:
    file.write("safe=" + str(safe).lower() + "\n")
