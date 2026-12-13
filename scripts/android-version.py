from pathlib import Path
import os
import re

path = Path("android/app/build.gradle")
text = path.read_text(encoding="utf-8")
number = int(os.environ["BUILD_NUMBER"])
text, code_count = re.subn(r'(?m)^([ \t]*versionCode[ \t]+)\d+[ \t]*$', lambda m: m[1] + str(1000 + number), text)
text, name_count = re.subn(r"""(?m)^([ \t]*versionName[ \t]+)["'][^"'\n]*["'][ \t]*$""", lambda m: m[1] + '"0.1.' + str(number) + '"', text)
if (code_count, name_count) != (1, 1):
    raise SystemExit("Unexpected Android template version fields")
path.write_text(text, encoding="utf-8")
print(f"Android version 0.1.{number}, code {1000 + number}")
