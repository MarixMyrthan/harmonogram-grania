"""Audit all resolved dependencies, including native build tooling."""
import json
import os
from pathlib import Path
import shutil
import subprocess

out = Path("dependency-report")
out.mkdir(exist_ok=True)
shutil.copyfile("package-lock.json", out / "package-lock.json")

def audit(args, name):
    try:
        result = subprocess.run(["npm", "audit", *args, "--json"], capture_output=True, text=True, timeout=120)
        report = json.loads(result.stdout)
        if not isinstance(report, dict):
            raise ValueError("Invalid audit response")
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        report = {"error": type(error).__name__}
    (out / name).write_text(json.dumps(report, indent=2) + "\n")
    counts = report.get("metadata", {}).get("vulnerabilities", {})
    print(name + ":", counts if counts else "not available")
    for package, issue in report.get("vulnerabilities", {}).items():
        if issue.get("severity") in ("high", "critical"):
            print("Audit finding:", package, issue.get("severity"), issue.get("range"))
    return "error" not in report and all(isinstance(counts.get(k), int) and counts[k] == 0 for k in ("high", "critical"))

production_safe = audit(["--omit=dev"], "npm-audit.json")
all_safe = audit([], "npm-audit-all.json")
safe = production_safe and all_safe
if not safe:
    print("::warning::npm audit has high/critical findings or is unavailable; public release will be blocked.")
with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as file:
    file.write("safe=" + str(safe).lower() + "\n")
