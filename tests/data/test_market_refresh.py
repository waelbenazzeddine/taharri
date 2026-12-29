import copy
import csv
import io
import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import prepare_data as ecb
from scripts import nbu_metals as nbu
from scripts.refresh_market import FX_SPECS, stage

TODAY = date(2026, 12, 7)
FIXTURE_END = "2026-12-06"


class CombinedMarketRefreshTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fx = {}
        for currency, name in FX_SPECS:
            raw = ecb.read(ecb.PATH.with_name(name), currency)
            raw["observations"] = [row for row in raw["observations"] if row[0] <= FIXTURE_END]
            raw["closures"] = [day for day in raw["closures"] if day <= FIXTURE_END]
            raw["metadata"] = ecb.metadata(raw["observations"], raw["closures"], "a" * 64, FIXTURE_END, currency)
            cls.fx[currency] = raw
        cls.nbu = json.loads(nbu.PATH.read_bytes())
        cls.nbu["observations"] = [row for row in cls.nbu["observations"] if row[0] <= FIXTURE_END]
        cls.nbu["metadata"].update(last=FIXTURE_END, retrieved=FIXTURE_END, count=len(cls.nbu["observations"]))
        cls.nbu["version"] = nbu.sha(nbu.canonical({key: cls.nbu[key] for key in ("source", "frequency", "unit", "observations")}))

    def setUp(self):
        source = self.enterContext(tempfile.TemporaryDirectory())
        self.source = Path(source)
        for currency, name in FX_SPECS:
            (self.source / name).write_bytes(ecb.encode(self.fx[currency]))
        (self.source / nbu.PATH.name).write_bytes(nbu.canonical(self.nbu))

    def fx_response(self, currency, append=False, revise=False):
        headers = [
            "KEY", "FREQ", "CURRENCY", "CURRENCY_DENOM", "EXR_TYPE", "EXR_SUFFIX",
            "OBS_STATUS", "UNIT", "UNIT_MULT", "TIME_PERIOD", "OBS_VALUE",
        ]
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(headers)
        fields = [ecb.series(currency), "D", currency, "EUR", "SP00", "A"]
        series = self.fx[currency]
        for index, (day, rate) in enumerate(series["observations"]):
            changed = "1.1788" if revise and index == 0 and currency == "USD" else rate
            writer.writerow(fields + ["A", currency, "0", day, changed])
        for day in series["closures"]:
            writer.writerow(fields + ["H", currency, "0", day, ""])
        if append:
            last_rate = series["observations"][-1][1]
            writer.writerow(fields + ["A", currency, "0", TODAY.isoformat(), last_rate])
        return buffer.getvalue().encode()

    def fx_fetchers(self, append=False, revise=False):
        return {
            currency: (lambda c=currency: self.fx_response(c, append=append, revise=revise))
            for currency in ecb.CURRENCIES
        }

    def metal_candidate(self, append=False, revised=False):
        value = copy.deepcopy(self.nbu)
        if append:
            value["observations"].append([TODAY.isoformat(), *value["observations"][-1][1:]])
        if revised:
            value["observations"][0][1] = "30.00000000"
            value["observations"][0][3] = "30.00000000"
        meta = value["metadata"]
        meta.update(last=value["observations"][-1][0], retrieved=TODAY.isoformat(), count=len(value["observations"]))
        value["version"] = nbu.sha(nbu.canonical({key: value[key] for key in ("source", "frequency", "unit", "observations")}))
        return value

    def test_identical_observations_preserve_original_bytes(self):
        with tempfile.TemporaryDirectory() as folder, patch("scripts.nbu_metals.snapshot", return_value=self.metal_candidate()):
            destination = Path(folder) / "candidate"
            changed, summary = stage(self.source, destination, TODAY, self.fx_fetchers())
            self.assertFalse(changed)
            self.assertIn("no meaningful changes", summary)
            for name in (*(n for _, n in FX_SPECS), nbu.PATH.name):
                self.assertEqual((self.source / name).read_bytes(), (destination / name).read_bytes())

    def test_joint_update_exposes_validated_snapshots_for_all_currencies(self):
        with tempfile.TemporaryDirectory() as folder, patch("scripts.nbu_metals.snapshot", return_value=self.metal_candidate(append=True)):
            destination = Path(folder) / "candidate"
            changed, summary = stage(self.source, destination, TODAY, self.fx_fetchers(append=True))
            self.assertTrue(changed)
            self.assertEqual(summary.count("+1 observations"), 5)
            for currency, name in FX_SPECS:
                self.assertEqual(ecb.read(destination / name, currency)["metadata"]["last"], TODAY.isoformat())
                self.assertEqual(ecb.read(self.source / name, currency), self.fx[currency])
            nbu.validate(json.loads((destination / nbu.PATH.name).read_bytes()))

    def test_a_revision_or_failed_second_download_leaves_no_candidate(self):
        cases = [
            (self.fx_fetchers(revise=True), self.metal_candidate()),
            (self.fx_fetchers(append=True), self.metal_candidate(revised=True)),
            (self.fx_fetchers(append=True), OSError("provider unavailable")),
        ]
        for fetch, metal in cases:
            with self.subTest(metal=type(metal)), tempfile.TemporaryDirectory() as folder:
                destination = Path(folder) / "candidate"
                replacements = {"side_effect": metal} if isinstance(metal, OSError) else {"return_value": metal}
                with patch("scripts.nbu_metals.snapshot", **replacements), self.assertRaises((ValueError, OSError)):
                    stage(self.source, destination, TODAY, fetch)
                self.assertEqual(list(Path(folder).iterdir()), [])
                for currency, name in FX_SPECS:
                    self.assertEqual(ecb.read(self.source / name, currency), self.fx[currency])
                self.assertEqual(json.loads((self.source / nbu.PATH.name).read_bytes()), self.nbu)

    def test_detects_removed_historical_rows_and_closures(self):
        usd = self.fx["USD"]
        candidate = {**usd, "observations": usd["observations"][1:]}
        with self.assertRaisesRegex(ValueError, "missing"):
            ecb.compare_previous(usd, candidate)
        with self.assertRaisesRegex(ValueError, "closure changes"):
            ecb.compare_previous(usd, {**usd, "closures": usd["closures"][1:]})
        candidate = {**self.nbu, "observations": self.nbu["observations"][1:]}
        with self.assertRaisesRegex(ValueError, "missing"):
            nbu.compare_previous(self.nbu, candidate)
