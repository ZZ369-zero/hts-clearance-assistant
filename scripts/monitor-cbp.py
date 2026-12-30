"""Check reviewed ACE messages without changing any approved tariff or enterprise."""
import json
import os
import re
import runpy
import sys
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

review = runpy.run_path(str(Path(__file__).with_name("review-cbp.py")))
OUTPUT = review["ROOT"] / "public/data/cbp-status.json"


def collect(directory, pins, previous, stamp):
    results = {}
    for docket, pin in pins.items():
        rev = review["revision"](pin)
        prior = previous.get("cases", {}).get(docket, {})
        if prior.get("revision") != rev:
            prior = {}
        entry = {"message": pin["message"], "revision": rev, "verifiedAt": prior.get("verifiedAt")}
        try:
            review["validate"](directory, docket, pin)
            entry.update(status="ok", verifiedAt=stamp)
        except review["InstructionIssue"] as issue:
            entry["status"] = issue.kind
            if re.fullmatch(r"\d{7}", issue.related or ""):
                entry["related"] = issue.related
        except (ValueError, OSError, KeyError, IndexError, TypeError, AttributeError):
            # A network outage cannot reverse a previously identified conflict.
            if prior.get("status") in {"inactive", "missing", "changed", "newer"}:
                entry.update(status=prior["status"], retryFailed=True)
                if re.fullmatch(r"\d{7}", prior.get("related") or ""):
                    entry["related"] = prior["related"]
            else:
                entry["status"] = "unavailable"
        results[docket] = entry
    return {"attemptedAt": stamp, "cases": results}


def publish(directory, output=OUTPUT):
    # A manual replay of stored files cannot advance the online verification time.
    started = datetime.fromtimestamp((directory / "started").stat().st_mtime, timezone.utc)
    now = datetime.now(timezone.utc)
    if not 0 <= (now - started).total_seconds() <= 900:
        raise ValueError("ACE collection window expired")
    for f in directory.glob("*.json"):
        if f.stat().st_mtime < started.timestamp() - 1:
            raise ValueError("ACE response predates collection")
    stamp = now.isoformat(timespec="seconds").replace("+00:00", "Z")
    pins = review["read"](review["PINS"])
    previous = review["read"](output) if output.exists() else {}
    data = collect(directory, pins, previous, stamp)
    tmp = output.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf8")
    tmp.replace(output)
    alerts = []
    restored = []
    for key, row in data["cases"].items():
        if row["status"] != "ok":
            note = f'{key} / {row["message"]}: {row["status"]}'
            if "related" in row:
                note += " / " + row["related"]
            alerts.append(note)
            print("::warning::ACE " + note)
        elif previous.get("cases", {}).get(key, {}).get("status") not in (None, "ok"):
            restored.append(key)
    summary = f'ACE {stamp} | {len(pins)-len(alerts)}/{len(pins)} verified | {len(alerts)} require review'
    print(summary)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf8") as f:
            print("### CBP public messages\n\n" + summary + "\n", file=f)
            for warning in alerts:
                print("- " + warning, file=f)
            if restored:
                print("\nVerified again: " + ", ".join(restored), file=f)


if __name__ == "__main__":
    if sys.argv[1] == "--failed":
        with TemporaryDirectory() as empty:
            (Path(empty) / "started").touch()
            publish(Path(empty))
    else:
        publish(Path(sys.argv[1]))
