"""Stage all public market snapshots (ECB USD/GBP/CAD/CHF + NBU metals) before exposing an update candidate."""

import argparse
import json
import os
import shutil
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import prepare_data as ecb
from scripts import nbu_metals as nbu

FX_SPECS = tuple((currency, f"ecb-{currency.lower()}.json") for currency in ecb.CURRENCIES)
NAMES = tuple(name for _, name in FX_SPECS) + (nbu.PATH.name,)


def load_metal(path):
    value = json.loads(path.read_bytes())
    nbu.validate(value)
    return value


def _ecb_fetcher(fetch_ecb, currency):
    if fetch_ecb is None:
        return None
    if isinstance(fetch_ecb, dict):
        return fetch_ecb.get(currency)
    if callable(fetch_ecb):
        try:
            return lambda c=currency: fetch_ecb(c)
        except TypeError:
            return fetch_ecb
    raise TypeError("fetch_ecb must be None, a mapping, or a callable")


def stage(source, destination, today, fetch_ecb=None, fetch_nbu=nbu.download):
    if destination.exists():
        raise ValueError("Use a new candidate directory")
    with tempfile.TemporaryDirectory(dir=destination.parent) as temp:
        candidate = Path(temp) / "snapshots"
        candidate.mkdir()
        before = [
            *(ecb.read(source / name, currency) for currency, name in FX_SPECS),
            load_metal(source / nbu.PATH.name),
        ]
        for name in NAMES:
            shutil.copyfile(source / name, candidate / name)
        for currency, name in FX_SPECS:
            fetcher = _ecb_fetcher(fetch_ecb, currency)
            ecb.refresh(candidate / name, fetcher, today, currency=currency)
        nbu.refresh(candidate / nbu.PATH.name, today, today, fetch_nbu)
        after = [
            *(ecb.read(candidate / name, currency) for currency, name in FX_SPECS),
            load_metal(candidate / nbu.PATH.name),
        ]
        labels = [*(f"ECB {currency} per EUR" for currency in ecb.CURRENCIES), "NBU gold and silver"]
        lines = ["## Validated market update"]
        changed = False
        for label, old, updated in zip(labels, before, after):
            meta = updated["metadata"]
            previous = old["metadata"]
            changed |= previous["count"] != meta["count"] or previous.get("knownClosures") != meta.get("knownClosures")
            version = meta.get("version") or updated["version"]
            added = meta["count"] - previous["count"]
            old_dates = {row[0] for row in old["observations"]}
            backfilled = sum(row[0] < previous["last"] and row[0] not in old_dates for row in updated["observations"])
            closures = meta.get("knownClosures", 0) - previous.get("knownClosures", 0)
            extra = (f" {backfilled} historical additions." if backfilled else "") + (
                f" {closures:+} closure markers." if closures else ""
            )
            lines.append(
                f"- {label}. {added:+} observations.{extra} {meta['first']} through {meta['last']}. "
                f"Retrieved {meta['retrieved']}. Snapshot `{version}`."
            )
        lines.append("Existing observation values and recorded closures were preserved.")
        if not changed:
            lines.append("The providers returned no meaningful changes.")
        summary = "\n\n".join(lines) + "\n"
        (candidate / "summary.md").write_text(summary, encoding="utf-8")
        os.replace(candidate, destination)
    return changed, summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    changed, summary = stage(ecb.PATH.parent, args.out, datetime.now(timezone.utc).date())
    print(summary)
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            output.write("changed=" + str(changed).lower() + "\n")
