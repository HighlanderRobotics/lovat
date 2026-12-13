"""Launch the isolated Dashboard APK and check its sample Home and Picklists."""
import re
import subprocess
import sys
import time
from pathlib import Path
from xml.etree import ElementTree

PACKAGE = "com.frc8033.lovatdashboard.fixture"
UI_PATH = "/sdcard/lovat-dashboard-fixture.xml"
LAST_TREE = None
SERIAL = None


def adb(*args):
    target = ["-s", SERIAL] if SERIAL else []
    return subprocess.check_output(["adb", *target, *args], timeout=25, text=True, stderr=subprocess.STDOUT)


def center(xml, label):
    for node in ElementTree.fromstring(xml).iter("node"):
        if node.get("package") != PACKAGE or not any(node.get(key) == label for key in ("text", "content-desc")):
            continue
        bounds = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if bounds:
            left, top, right, bottom = map(int, bounds.groups())
            if left < right and top < bottom:
                return (left + right) // 2, (top + bottom) // 2
    return None


def fixture_labels(xml):
    labels = []
    for node in ElementTree.fromstring(xml).iter("node"):
        if node.get("package") != PACKAGE or node.get("password") == "true" or node.get("class") == "android.widget.EditText":
            continue
        for key in ("text", "content-desc"):
            value = " ".join(node.get(key, "").split())[:100]
            if value and value not in labels:
                labels.append(value)
            if len(labels) == 35:
                return labels
    return labels


def fixture_event_pids(log):
    package = re.escape(PACKAGE)
    patterns = (
        rf"am_proc_start\s*\([^)]*\):\s*\[\d+,(\d+),\d+,{package},",
        rf"am_proc_died\s*\([^)]*\):\s*\[\d+,(\d+),{package},",
    )
    return list(dict.fromkeys(pid for line in log.splitlines() for p in patterns
                              for pid in re.findall(p, line)))[-3:]


def device_output(*args):
    # A diagnostic failure must not hide the original test failure.
    try:
        return adb(*args)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError):
        return ""


def diagnostics():
    event_log = device_output("logcat", "-b", "events", "-d", "-v", "brief", "-t", "1000",
                              "am_proc_start:I", "am_proc_died:I", "*:S")
    pids = fixture_event_pids(event_log)
    running = re.findall(r"\b\d+\b", device_output("shell", "pidof", PACKAGE))
    pids = list(dict.fromkeys(pids + running))[-3:]
    print(f"Fixture process running: {bool(running)}; observed process IDs: {pids or 'none'}")
    activity = device_output("shell", "dumpsys", "activity", "activities")
    foreground = [line.strip()[:220] for line in activity.splitlines()
                  if PACKAGE + "/" in line and "ResumedActivity" in line]
    print("Fixture foreground:", foreground[-1] if foreground else "not reported")
    if LAST_TREE:
        try:
            print("Visible fixture labels (last valid UI dump):", fixture_labels(LAST_TREE))
        except ElementTree.ParseError:
            print("No parseable UI dump for the fixture.")
    else:
        print("No UI dump returned; UIAutomator may be waiting for an idle window.")
    for pid in pids:
        logs = device_output("logcat", "-d", "-v", "brief", "--pid=" + pid, "-b", "main", "-b", "crash",
                             "ReactNativeJS:V", "ReactNative:W", "AndroidRuntime:E", "libc:F", "*:S")
        print(f"App-only React Native/crash logs for PID {pid}:")
        print("\n".join(line[:400] for line in logs.splitlines()[-60:]) or "(none)")


def visible(*labels):
    global LAST_TREE
    deadline = time.monotonic() + 70
    while time.monotonic() < deadline:
        try:
            adb("shell", "uiautomator", "dump", UI_PATH)
            LAST_TREE = adb("shell", "cat", UI_PATH)
            for label in labels:
                result = center(LAST_TREE, label)
                if result:
                    return result
        except (ElementTree.ParseError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            pass
        time.sleep(1)
    raise AssertionError(f"Installed Dashboard did not show any of {labels!r}")


def tap(label):
    x, y = visible(label)
    adb("shell", "input", "tap", str(x), str(y))


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        data = f'''<hierarchy>
          <node package="system.example" text="Picklists" bounds="[1,1][2,2]"/>
          <node package="{PACKAGE}" text="Picklists" bounds="[0,0][0,0]"/>
          <node package="{PACKAGE}" content-desc="Picklists" bounds="[10,30][40,70]"/>
          <node package="{PACKAGE}" text="Filtered password" password="true"/>
          <node package="{PACKAGE}" text="Filtered input" class="android.widget.EditText"/>
          <node package="system.example" text="Filtered system label"/>
        </hierarchy>'''
        assert center(data, "Picklists") == (25, 50)
        assert center(data, "Pick") is None
        assert fixture_labels(data) == ["Picklists"]
        sample = f"""I/am_proc_start( 123): [0,313,10081,{PACKAGE},top-activity,fixture]
I/am_proc_died ( 123): [0,313,{PACKAGE},0,2]
I/am_proc_start( 123): [0,917,10081,{PACKAGE}.other,top-activity,other]
I/am_proc_start( 123): [0,314,10081,{PACKAGE},top-activity,fixture]"""
        assert fixture_event_pids(sample) == ["313", "314"]
    elif len(sys.argv) == 2:
        apk = Path(sys.argv[1]).resolve(strict=True)
        assert apk.suffix == ".apk"
        emulators = re.findall(r"^(emulator-\d+)\s+device(?:\s|$)", adb("devices"), flags=re.M)
        if len(emulators) != 1:
            raise RuntimeError("Expected exactly one online Android emulator")
        SERIAL = emulators[0]
        print("Installing isolated fixture:", adb("install", str(apk)).strip())
        try:
            print("Launching isolated fixture:")
            print(adb("shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity").strip())
            # The synthetic event name independently proves fixture data is displayed
            # even if the Android accessibility tree excludes the browser-only banner.
            visible("Browser preview · sample data only", "Preview Invitational")
            print("Installed fixture Home visible.")
            tap("Picklists")
            tap("Sample weighted ranking")
            visible("4.75")
            print("Installed Android fixture opened a weighted picklist with no network permission.")
        except Exception:
            diagnostics()
            raise
    else:
        raise SystemExit("Pass the Android fixture APK or --self-test.")
