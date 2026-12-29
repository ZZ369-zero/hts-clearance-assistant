"""Check FDA's published FD flag definitions when the HTML guide is unavailable."""
import hashlib
import io
import json
import re
from urllib.request import urlopen
from pypdf import PdfReader

url = "https://www.fda.gov/media/166525/download"
with urlopen(url, timeout=35) as response:
    pdf = PdfReader(io.BytesIO(response.read()))
# Prefer the known chapter 6 location but allow pagination changes.
for i in sorted(range(len(pdf.pages)), key=lambda i: abs(i - 541))[:45]:
    text = re.sub(r"\s+", " ", pdf.pages[i].extract_text())
    if "FDA" in text and all(flag in text for flag in ("FD1", "FD2", "FD3", "FD4")):
        print(json.dumps({"url": url + "#page=" + str(i+1),
                          "digest": hashlib.sha256(text.encode()).hexdigest()}))
        break
else:
    raise ValueError("FD flag definitions missing from FDA manual")
