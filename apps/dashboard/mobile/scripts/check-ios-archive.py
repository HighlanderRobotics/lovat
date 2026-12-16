"""Read-only checks for an archived Lovat Dashboard iOS build. Requires macOS."""
import argparse
from datetime import datetime, timezone
from pathlib import Path
import plistlib
import re
import subprocess

APP_ID = "com.frc8033.lovatdashboard"
EXTENSION_ID = APP_ID + ".ExpoWidgetsTarget"
GROUP = "group." + APP_ID
GROUP_KEY = "com.apple.security.application-groups"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def version(value):
    require(isinstance(value, str) and re.fullmatch(r"\d+\.\d+(\.\d+)?", value),
            "Missing or invalid minimum iOS version")
    parts = [int(part) for part in value.split(".")]
    return tuple((parts + [0])[:3])


def plist(path):
    with path.open("rb") as stream:
        return plistlib.load(stream)


def run(*command):
    result = subprocess.run(command, capture_output=True, check=False)
    require(result.returncode == 0, f"{Path(command[0]).name} {command[1]} failed for {Path(command[-1]).name}")
    return result.stdout


def bundle_evidence(path):
    metadata = plist(path / "Info.plist")
    run("/usr/bin/codesign", "--verify", "--strict", str(path))
    signed = plistlib.loads(run("/usr/bin/codesign", "--display", "--entitlements", "-", "--xml", str(path)))
    profile = plistlib.loads(run("/usr/bin/security", "cms", "-D", "-i", str(path / "embedded.mobileprovision")))
    return metadata, signed, profile


def check_bundle(evidence, bundle_id, expected_team_id):
    metadata, signed, profile = evidence
    require(metadata.get("CFBundleIdentifier") == bundle_id, f"Unexpected bundle ID: expected {bundle_id}")
    require(signed.get("com.apple.developer.team-identifier") == expected_team_id,
            f"{bundle_id}: signature uses the wrong Apple team")
    require(expected_team_id in profile.get("TeamIdentifier", []),
            f"{bundle_id}: profile uses the wrong Apple team")
    app_identifier = signed.get("application-identifier")
    prefix, _, suffix = (app_identifier or "").partition(".")
    require(suffix == bundle_id and prefix in profile.get("ApplicationIdentifierPrefix", []),
            f"{bundle_id}: signature does not match the profile app identifier prefix")
    permitted = profile.get("Entitlements", {})
    profile_id = permitted.get("application-identifier")
    require(profile_id in (app_identifier, prefix + ".*"),
            f"{bundle_id}: app identifier is not authorized by the profile")
    require(GROUP in signed.get(GROUP_KEY, []) and GROUP in permitted.get(GROUP_KEY, []),
            f"{bundle_id}: shared App Group missing from signature or profile")
    require(signed.get("get-task-allow", False) is False and permitted.get("get-task-allow", False) is False,
            f"{bundle_id}: development signing is not valid for the distribution archive")
    expires = profile.get("ExpirationDate")
    require(isinstance(expires, datetime), f"{bundle_id}: provisioning profile has no expiration")
    require(expires.replace(tzinfo=timezone.utc) > datetime.now(timezone.utc),
            f"{bundle_id}: embedded provisioning profile expired")
    return metadata


def validate(host_evidence, extension_evidence, expected_minimum, expected_team_id):
    host = check_bundle(host_evidence, APP_ID, expected_team_id)
    extension = check_bundle(extension_evidence, EXTENSION_ID, expected_team_id)
    require(host.get("NSSupportsLiveActivities") is True, "Host does not declare Live Activities support")
    require(extension.get("NSExtension", {}).get("NSExtensionPointIdentifier") == "com.apple.widgetkit-extension",
            "Live Activity target is not a WidgetKit extension")
    require(host_evidence[1]["application-identifier"].split(".")[0] ==
            extension_evidence[1]["application-identifier"].split(".")[0],
            "Host and extension have different App ID prefixes")
    for field in ("CFBundleShortVersionString", "CFBundleVersion"):
        require(host.get(field) and host[field] == extension.get(field), f"{field} must match in host and extension")
    require(version(host.get("MinimumOSVersion")) == version(expected_minimum),
            f"Host minimum iOS is {host.get('MinimumOSVersion')}; expected {expected_minimum}")
    require(version(extension.get("MinimumOSVersion")) <= version(expected_minimum),
            "Live Activity extension requires newer iOS than the app; check the deployment target")
    return host


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--expected-min-ios", required=True, help="Approved release minimum, not the SDK guess")
    parser.add_argument("--team-id", required=True, help="Apple Developer team ID of the existing Dashboard app")
    args = parser.parse_args()
    try:
        require(args.archive.suffix == ".xcarchive" and args.archive.is_dir(), "Provide an Xcode .xcarchive directory")
        apps = list((args.archive / "Products" / "Applications").glob("*.app"))
        require(len(apps) == 1, "Expected exactly one archived app")
        extensions = [candidate for candidate in (apps[0] / "PlugIns").glob("*.appex")
                      if plist(candidate / "Info.plist").get("CFBundleIdentifier") == EXTENSION_ID]
        require(len(extensions) == 1, "Expected exactly one Dashboard Live Activity extension")
        host = validate(bundle_evidence(apps[0]), bundle_evidence(extensions[0]), args.expected_min_ios, args.team_id)
    except (OSError, ValueError, plistlib.InvalidFileException) as error:
        parser.exit(1, f"Archive check failed: {error}\n")
    print(f"Archive checks passed: {APP_ID} {host['CFBundleShortVersionString']} ({host['CFBundleVersion']}), "
          f"iOS {host['MinimumOSVersion']}+. Verify the exported build and installed upgrade separately.")


if __name__ == "__main__":
    main()
