"""Launch the isolated Dashboard APK and open a weighted picklist without a network."""
import re
import subprocess
import sys
import time
from pathlib import Path
from xml.etree import ElementTree

PACKAGE = "com.frc8033.lovatdashboard.fixture"
UI_PATH = "/sdcard/lovat-dashboard-fixture.xml"


def adb(*args):
    return subprocess.check_output(["adb", *args], timeout=25, text=True, stderr=subprocess.STDOUT)


def center(xml, label):
    for node in ElementTree.fromstring(xml).iter("node"):
        if not any(node.get(key) == label for key in ("text", "content-desc")):
            continue
        bounds = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if bounds:
            left, top, right, bottom = map(int, bounds.groups())
            if left < right and top < bottom:
                return (left + right) // 2, (top + bottom) // 2
    return None


def visible(label):
    deadline = time.monotonic() + 70
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", UI_PATH)
            result = center(adb("shell", "cat", UI_PATH), label)
            if result:
                return result
        except (ElementTree.ParseError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            pass
        time.sleep(1)
    raise AssertionError(f"Installed Dashboard did not show {label!r}")


def tap(label):
    x, y = visible(label)
    adb("shell", "input", "tap", str(x), str(y))


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        data = '<hierarchy><node text="Picklists" bounds="[0,0][0,0]"/><node content-desc="Picklists" bounds="[10,30][40,70]"/></hierarchy>'
        assert center(data, "Picklists") == (25, 50)
        assert center(data, "Pick") is None
    elif len(sys.argv) == 2:
        apk = Path(sys.argv[1]).resolve(strict=True)
        assert apk.suffix == ".apk"
        adb("install", str(apk))
        try:
            adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
            visible("Browser preview · sample data only")
            tap("Picklists")
            tap("Sample weighted ranking")
            visible("4.75")
            print("Installed Android fixture opened a weighted picklist with no network permission.")
        except Exception:
            print(adb("logcat", "-d", "-t", "300", "ReactNativeJS:E", "AndroidRuntime:E", "*:S"))
            raise
    else:
        raise SystemExit("Pass the Android fixture APK or --self-test.")
