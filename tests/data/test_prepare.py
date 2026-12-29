import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

import prepare_data as pipeline


class DatasetPipelineTests(unittest.TestCase):
    def test_bundled_snapshot_has_official_observations_and_closures(self):
        value = pipeline.read(pipeline.PATH)
        dates = [entry[0] for entry in value["observations"]]
        self.assertEqual(value["metadata"]["unit"], "USD per EUR")
        self.assertEqual(value["metadata"]["imputation"], "none")
        self.assertEqual(value["metadata"]["frequency"], "daily business days")
        self.assertEqual(len(set(dates)), len(dates))
        self.assertEqual(dates[0], "1999-01-04")
        self.assertFalse(any(date.fromisoformat(day).weekday() > 4 for day in dates))
        self.assertIn("2000-12-25", value["closures"])

    def test_failed_download_and_invalid_schema_preserve_previous_bytes(self):
        for download in [
            lambda: b"<body>Access denied</body>",
            lambda: b"bad-date,NaN",
            lambda: b"x" * (pipeline.MAX_BYTES + 1),
        ]:
            with (
                self.subTest(download=download),
                tempfile.TemporaryDirectory() as folder,
            ):
                path = Path(folder) / "existing.json"
                original = pipeline.PATH.read_bytes()
                path.write_bytes(original)
                with self.assertRaises(ValueError):
                    pipeline.refresh(path, download=download)
                self.assertEqual(path.read_bytes(), original)
                self.assertEqual(list(path.parent.iterdir()), [path])

    def test_nonfinite_values_weekends_and_duplicate_dates_are_rejected(self):
        for rows in [
            [["2024-02-23", "Inf"]],
            [["2024-02-24", "1.2"]],
            [["2024-02-23", "1.2"], ["2024-02-23", "1.2"]],
        ]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                pipeline.validate_rows(rows, "2024-02-26")

    def test_fetch_uses_default_verified_tls_configuration(self):
        with patch("prepare_data.urlopen") as mock:
            mock.side_effect = OSError("network unavailable")
            with tempfile.TemporaryDirectory() as folder:
                with self.assertRaises(OSError):
                    pipeline.refresh(Path(folder) / "market.json")
            args, kwargs = mock.call_args
            self.assertEqual(args[0].full_url, pipeline.URL)
            self.assertNotIn("context", kwargs)

    def test_tampered_dataset_checksum_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "test.json"
            original = pipeline.PATH.read_bytes()
            target.write_bytes(original.replace(b"1.1789", b"1.1788", 1))
            with self.assertRaisesRegex(ValueError, "checksum"):
                pipeline.read(target)
