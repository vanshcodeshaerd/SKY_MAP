"""Regression tests for DE421 vs client ephemeris audit script."""

import json
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent


def test_ar_ephemeris_audit_runs_and_reports_agreement():
    script = BACKEND / "scripts" / "ar_ephemeris_audit.py"
    result = subprocess.run(
        [sys.executable, str(script), "--lat", "34.05", "--lon", "-118.24"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=180,
    )
    assert result.returncode == 0, result.stderr or result.stdout
    payload = json.loads(result.stdout.split("PASS")[0].strip())
    assert payload["summary"]["agreement_ok"] is True
    assert payload["summary"]["max_azimuth_error_deg"] < 0.35
    assert payload["summary"]["max_altitude_error_deg"] < 0.6
    for body, entry in payload["agreement"].items():
        assert "error" not in entry, body