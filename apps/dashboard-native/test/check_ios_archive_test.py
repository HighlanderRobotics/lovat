"""Synthetic archive metadata; never requires signing credentials."""
import importlib.util
from datetime import datetime, timezone, timedelta
from pathlib import Path
import unittest

version_checker = Path(__file__).resolve().parents[1] / "scripts" / "check-ios-archive.py"
spec = importlib.util.spec_from_file_location("archive_check", version_checker)
archive_check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(archive_check)
TEAM = "ABCDE12345"


def evidence(bundle_id):
    signed = {
        "com.apple.developer.team-identifier": TEAM,
        "application-identifier": f"{TEAM}.{bundle_id}",
        archive_check.GROUP_KEY: [archive_check.GROUP],
    }
    return (
        {
            "CFBundleIdentifier": bundle_id,
            "CFBundleShortVersionString": "26.2.0",
            "CFBundleVersion": "9",
            "MinimumOSVersion": "16.4",
            "NSSupportsLiveActivities": True,
            "NSExtension": {"NSExtensionPointIdentifier": "com.apple.widgetkit-extension"},
        },
        signed,
        {
            "TeamIdentifier": [TEAM],
            "ApplicationIdentifierPrefix": [TEAM],
            "ExpirationDate": datetime.now(timezone.utc) + timedelta(days=1),
            "Entitlements": dict(signed),
        },
    )


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.host = evidence(archive_check.APP_ID)
        self.extension = evidence(archive_check.EXTENSION_ID)

    def check(self, minimum="16.4"):
        return archive_check.validate(self.host, self.extension, minimum, TEAM)

    def test_accepts_matching_archive(self):
        self.assertEqual(self.check("16.4.0")["CFBundleVersion"], "9")

    def test_requires_explicit_minimum_change(self):
        with self.assertRaisesRegex(ValueError, "Host minimum iOS is 16.4; expected 15.0"):
            self.check("15.0")

    def test_extension_cannot_raise_minimum_silently(self):
        self.extension[0]["MinimumOSVersion"] = "17.0"
        with self.assertRaisesRegex(ValueError, "extension requires newer iOS"):
            self.check()

    def test_rejects_wrong_team(self):
        self.host[1]["com.apple.developer.team-identifier"] = "WRONG"
        with self.assertRaisesRegex(ValueError, "wrong Apple team"):
            self.check()

    def test_rejects_missing_group_in_extension_profile(self):
        del self.extension[2]["Entitlements"][archive_check.GROUP_KEY]
        with self.assertRaisesRegex(ValueError, "App Group missing"):
            self.check()

    def test_rejects_extension_build_number_mismatch(self):
        self.extension[0]["CFBundleVersion"] = "8"
        with self.assertRaisesRegex(ValueError, "CFBundleVersion must match"):
            self.check()

    def test_rejects_development_profile(self):
        self.host[2]["Entitlements"]["get-task-allow"] = True
        with self.assertRaisesRegex(ValueError, "development signing"):
            self.check()

    def test_rejects_expired_profile(self):
        self.host[2]["ExpirationDate"] -= timedelta(days=2)
        with self.assertRaisesRegex(ValueError, "profile expired"):
            self.check()


if __name__ == "__main__":
    unittest.main()
