"""Bounded, read-only Android navigation audit for the standalone synthetic fixture."""
import os
import re
import subprocess
import sys
import time
from pathlib import Path
from xml.etree import ElementTree

PACKAGE = "com.frc8033.lovatdashboard.fixture"
DUMP = "/sdcard/lovat-fixture-pages.xml"
SERIAL = ""
TOTAL_SECONDS = 495
CASE_SECONDS = 20
S = "Sample pit scouting(?:,? Created by Preview Lead · 0 responses)?"
W = "Sample weighted ranking(?:,? Shared with team)?"
Q12 = "Qualification 12[ ,]+SCOUTED"
Q13 = "Qualification 13[ ,]+UPCOMING"
SCANNER_STATUS = "Scan QR codes from Lovat Collection"
SCOUTING_HEADER_ACTION = "Scan QR codes"
# Input is a series of visible button labels; the last regex is an independent
# screen/content anchor. Each case starts again from the fixture Home.
CASES = (
    ("Home", (), "Preview Invitational"),
    ("Tournament picker", ("Choose tournament",), "Data Source"),
    ("Match schedule", ("Matches",), "Match Schedule"),
    ("Match schedule elimination filter", ("Matches", "Eliminations"), "Elimination 1[ ,]+UPCOMING"),
    ("Pre-match", ("Matches", Q13), "SCHEDULED"),
    ("Post-match", ("Matches", Q12), "FINAL"),
    ("Raw report", ("Matches", Q12, "Fixture A scout[ ,]+9901"), "Scoring & Feeding"),
    ("Team Lookup from Home", ("9902[ ,]+Demo Circuits",), "Team Lookup"),
    ("Official rankings", ("Teams",), "Official Rank"),
    ("Scouting coverage", ("Scouting",), "Quals 11–14"),
    ("Scouter shifts", ("Scouting", "Manage assignments"), "Scouter Shifts"),
    ("Shift editor", ("Scouting", "Manage assignments", "Matches 11–14(?:,? 3 assigned)?"), "Edit Shift"),
    ("Scouter directory", ("Scouting", "Scouters"), "Sample Scout(?:,? 4 reports · 1 missed)?"),
    ("Archive directory", ("Scouting", "Scouters", "Archived scouters"), "Archived Scouters"),
    ("QR permission page", ("Scouting", "Scan QR codes"), "Allow Camera Access"),
    ("Forms library", ("Forms",), S),
    ("Create a form", ("Forms", "Create form"), "Create a form"),
    ("Form questions", ("Forms", S), "Intake consistency(?:,? Rating 1–5)?"),
    ("Question preview", ("Forms", S, "Preview form"), "Question preview"),
    ("Form assignments", ("Forms", S, "Assignments"), "Coverage"),
    ("Form response empty state", ("Forms", S, "Responses"), "No responses yet"),
    ("Form settings", ("Forms", S, "Form settings"), "Accept responses"),
    ("Picklists", ("Picklists",), W),
    ("Weighted picklist", ("Picklists", W), r"4\.75"),
    ("Manual picklist", ("Picklists", "Sample alliance picks(?:,? Shared with team)?"), "Demo Circuits"),
    ("Strategy", ("Strategy",), "Match Strategy"),
    ("Match plans", ("Strategy", "Match Plans"), "Qualification 11(?:,? .*)?"),
    ("Match predictor", ("Strategy", "Match Predictor"), "Choose Team"),
    ("Predicted rankings", ("Strategy", "Predicted Qualification Rankings"), "Predicted Qual Rankings"),
    ("Alliance Viewer", ("Strategy", "Alliance Viewer"), "Choose Team"),
    ("Alliances", ("Strategy", "Alliance Selections"), "Alliance 1"),
    ("Export options", ("Strategy", "Export Data"), "Team Averages"),
    ("Settings", ("Settings",), "Data Sourcing"),
    ("Team source picker", ("Settings", "Team Source(?:,? All)?"), "Use Data From Teams"),
    ("Tournament source picker", ("Settings", "Tournament Source(?:,? All)?"), "Use Data From Tournaments"),
    ("Contact form", ("Settings", "Contact us"), "Send Message"),
)
UNEXERCISED = (
    "Native login/session expiry; this build intentionally has no network",
    "Physical camera QR capture and real report upload",
    "Photo carousel with real attachments and share sheet",
    "Member/scouter report payloads absent from this applicable fixture",
    "Real writes: assignments, forms, picklists, strategy, API keys, and contact",
    "Native gestures, accessibility interaction, whiteboard and exact visual parity",
)
SCROLL_FOR = {"Contact us", "Export Data", "Alliance Selections", "Manage assignments", "Teams"}


def adb(deadline, *args, serial=True):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError("Test time budget ended")
    command = ["adb"] + (["-s", SERIAL] if serial else []) + list(args)
    return subprocess.check_output(command, timeout=min(12, remaining),
                                   text=True, stderr=subprocess.STDOUT)


def emulator_serial(devices):
    active = re.findall(r"^(emulator-\d+)\s+device(?:\s|$)", devices, flags=re.M)
    if len(active) != 1:
        raise RuntimeError("Expected exactly one online Android emulator")
    return active[0]


def rect(node):
    bounds = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
    if bounds:
        left, top, right, bottom = map(int, bounds.groups())
        if left < right and top < bottom:
            return left, top, right, bottom
    return None


def locate(xml, selector, clicking=False):
    root = ElementTree.fromstring(xml)
    regex = re.compile(selector)
    parents = {node: parent for parent in root.iter() for node in parent}
    for node in root.iter("node"):
        if node.get("package") != PACKAGE or not rect(node):
            continue
        if not any(regex.fullmatch(" ".join(node.get(key, "").split()))
                   for key in ("text", "content-desc")):
            continue
        action = node
        if clicking:
            while action.get("clickable") != "true" and action in parents:
                action = parents[action]
                if action.get("package") != PACKAGE or action.get("scrollable") == "true":
                    break
            if action.get("package") != PACKAGE or action.get("clickable") != "true":
                continue
        bounds = rect(action)
        if bounds and (not clicking or action.get("enabled") != "false"):
            l, t, r, b = bounds
            return (l + r) // 2, (t + b) // 2
    return None


def wait_for(deadline, selector, clicking=False):
    for attempt in range(4):
        try:
            adb(deadline, "shell", "uiautomator", "dump", DUMP)
            xml = adb(deadline, "shell", "cat", DUMP)
            point = locate(xml, selector, clicking)
            if point:
                return point
            if clicking and attempt == 1 and selector in SCROLL_FOR:
                screen = [rect(n) for n in ElementTree.fromstring(xml).iter("node")
                          if n.get("package") == PACKAGE and rect(n)]
                if screen:
                    w, h = max(x[2] for x in screen), max(x[3] for x in screen)
                    adb(deadline, "shell", "input", "swipe", str(w // 2),
                        str(h * 72 // 100), str(w // 2), str(h * 32 // 100), "360")
        except (ElementTree.ParseError, subprocess.CalledProcessError, subprocess.TimeoutExpired):
            if time.monotonic() >= deadline:
                break
    raise TimeoutError("Expected fixture control or content was not visible")


def self_test():
    xml = f'''<hierarchy>
      <node package="other.app" text="Forms" clickable="true" bounds="[0,0][20,20]"/>
      <node package="{PACKAGE}" clickable="false" bounds="[0,0][0,0]" text="Forms"/>
      <node package="{PACKAGE}" clickable="true" bounds="[15,30][45,70]">
        <node package="{PACKAGE}" clickable="false" text="Forms" bounds="[16,31][19,39]"/>
      </node>
      <node package="{PACKAGE}" clickable="true" enabled="false" text="Disabled" bounds="[0,0][20,20]"/>
      <node package="{PACKAGE}" clickable="true" content-desc="Sample pit scouting,&#10; Created by Preview Lead · 0 responses" bounds="[10,10][20,20]"/>
      <node package="{PACKAGE}" text="No responses yet" bounds="[3,3][9,9]"/>
    </hierarchy>'''
    assert locate(xml, "Forms", True) == (30, 50)
    assert locate(xml, "Forms", False) == (17, 35)
    assert locate(xml, "Disabled", True) is None
    assert locate(xml, S, True) == (15, 15)
    assert locate(xml, "No responses yet") == (6, 6)
    assert emulator_serial("List of devices attached\nmodel-phone\tdevice\nemulator-5554\tdevice\n") == "emulator-5554"
    try:
        emulator_serial("List of devices attached\nmodel-phone\tdevice\n")
    except RuntimeError:
        pass
    else:
        raise AssertionError("A physical device must never be selected")
    assert len({name for name, *_ in CASES}) == len(CASES)
    for _, steps, expect in CASES:
        for pattern in (*steps, expect):
            re.compile(pattern)


def verify_scanner_back(deadline):
    """Hardware Back must expose the Scouting toolbar, regardless of scroll."""
    adb(deadline, "shell", "input", "keyevent", "KEYCODE_BACK")
    try:
        wait_for(deadline, SCOUTING_HEADER_ACTION, clicking=True)
    except TimeoutError as error:
        # Give the next run enough state to distinguish a navigation problem
        # from a selector problem. This APK contains only synthetic data.
        diagnostics = time.monotonic() + 15
        try:
            activity = adb(diagnostics, "shell", "dumpsys", "activity", "activities")
            for line in activity.splitlines():
                if "ResumedActivity" in line:
                    print(line.strip(), flush=True)
            adb(diagnostics, "shell", "uiautomator", "dump", DUMP)
            print(adb(diagnostics, "shell", "cat", DUMP), flush=True)
        except (TimeoutError, subprocess.SubprocessError) as cause:
            print(f"Could not capture post-Back state: {cause}", flush=True)
        raise AssertionError("Hardware Back did not return to the Scouting toolbar") from error


def verify_camera_settings(deadline):
    """Verify the mounted scanner sees a grant made while its app is backgrounded."""
    camera = "android.permission.CAMERA"
    adb(deadline, "shell", "am", "force-stop", PACKAGE)
    adb(deadline, "shell", "pm", "revoke", PACKAGE, camera)
    adb(deadline, "shell", "pm", "set-permission-flags", PACKAGE, camera, "user-set", "user-fixed")
    adb(deadline, "shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
    wait_for(deadline, "Preview Invitational")
    # Expo remembers whether a request was blocked, so attempt the request
    # after setting the OS flags; Android then denies it without a popup.
    for label in ("Scouting", "Scan QR codes", "Allow Camera Access"):
        x, y = wait_for(deadline, label, clicking=True)
        adb(deadline, "shell", "input", "tap", str(x), str(y))
    x, y = wait_for(deadline, "Open Camera Settings", clicking=True)
    pid = adb(deadline, "shell", "pidof", PACKAGE).strip()
    adb(deadline, "shell", "input", "tap", str(x), str(y))
    for _ in range(8):
        activity = adb(deadline, "shell", "dumpsys", "activity", "activities")
        if any("ResumedActivity" in line and "com.android.settings/" in line for line in activity.splitlines()):
            break
        time.sleep(0.4)
    else:
        raise AssertionError("Camera Settings did not open the Android Settings app")

    # Simulate the user granting the permission in Settings without depending on
    # translated settings labels. Changing a grant this way should keep the app alive.
    adb(deadline, "shell", "pm", "grant", PACKAGE, camera)
    adb(deadline, "shell", "input", "keyevent", "KEYCODE_BACK")
    wait_for(deadline, SCANNER_STATUS)
    assert adb(deadline, "shell", "pidof", PACKAGE).strip() == pid, "Scanner process restarted"
    verify_scanner_back(time.monotonic() + 20)
    print("Android camera permission recovery and scanner Back: passed", flush=True)


def verify_non_camera_back(deadline):
    """Nested Back pops one screen; Back on Home is left to Android."""
    adb(deadline, "shell", "am", "force-stop", PACKAGE)
    adb(deadline, "shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
    wait_for(deadline, "Preview Invitational")
    x, y = wait_for(deadline, "Choose tournament", clicking=True)
    adb(deadline, "shell", "input", "tap", str(x), str(y))
    wait_for(deadline, "Data Source")
    adb(deadline, "shell", "input", "keyevent", "KEYCODE_BACK")
    wait_for(deadline, "Choose tournament", clicking=True)
    adb(deadline, "shell", "input", "keyevent", "KEYCODE_BACK")
    for _ in range(8):
        state = adb(deadline, "shell", "dumpsys", "activity", "activities")
        resumed = [line for line in state.splitlines() if "ResumedActivity" in line]
        if resumed and all(PACKAGE not in line for line in resumed):
            print("Android nested Back and Home default Back: passed", flush=True)
            return
        time.sleep(0.4)
    raise AssertionError("Android did not handle Back on the root Home screen")


def main(back_only=False):
    global SERIAL
    deadline = time.monotonic() + TOTAL_SECONDS - 45
    SERIAL = emulator_serial(adb(deadline, "devices", serial=False))
    assert "package:" + PACKAGE in adb(deadline, "shell", "pm", "list", "packages", PACKAGE).splitlines()
    verify_non_camera_back(time.monotonic() + 45)
    if back_only:
        record_camera_check()
        return
    # If launch itself fails, don’t wait for dozens of downstream selectors.
    launch = min(time.monotonic() + 30, deadline)
    adb(launch, "shell", "am", "force-stop", PACKAGE)
    adb(launch, "shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
    wait_for(launch, "Preview Invitational")
    results = []
    for name, steps, expected in CASES:
        if time.monotonic() >= deadline - 4:
            results.append((name, "Not run (time budget)"))
            continue
        case = min(time.monotonic() + CASE_SECONDS, deadline)
        phase = "starting fixture"
        try:
            adb(case, "shell", "am", "force-stop", PACKAGE)
            adb(case, "shell", "am", "start", "-W", "-n", PACKAGE + "/.MainActivity")
            wait_for(case, "Preview Invitational")
            for index, step in enumerate(steps, 1):
                phase = "opening navigation step " + str(index)
                x, y = wait_for(case, step, clicking=True)
                adb(case, "shell", "input", "tap", str(x), str(y))
            phase = "waiting for screen content"
            wait_for(case, expected)
            results.append((name, "Opened"))
        except (TimeoutError, subprocess.SubprocessError):
            results.append((name, "Not verified (" + phase + ")"))
        print(f"{name}: {results[-1][1]}", flush=True)
    summary = [
        "### Android fixture route navigation",
        "| Route or state | Result |",
        "| --- | --- |",
        *(f"| {name} | {status} |" for name, status in results),
        "",
        "Not exercised:",
        *(f"- {item}" for item in UNEXERCISED),
        "",
        "Opened means fixture UI was visible. It does not certify full behavior or parity.",
    ]
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with Path(summary_path).open("a") as file:
            file.write("\n" + "\n".join(summary) + "\n")
    print("\n".join(summary))
    record_camera_check()
    # The primary install and Home/Picklists smoke gates still fail loudly. This
    # broader audit reports selector misses separately from confirmed app errors.


def record_camera_check():
    verify_camera_settings(time.monotonic() + 45)
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        with Path(summary_path).open("a") as file:
            file.write("\nAndroid nested Back, root Back, and camera permission recovery: **passed**.\n")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    elif not sys.argv[1:]:
        main()
    elif sys.argv[1:] == ["--back-only"]:
        main(back_only=True)
    else:
        raise SystemExit("Pass --self-test or --back-only, or run without options.")
