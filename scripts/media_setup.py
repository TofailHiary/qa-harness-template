#!/usr/bin/env python3
"""Install and check what the template's video skills need: the companion skills, the browser, ffmpeg, the voices.

    python scripts/media_setup.py --target <project>             install what is missing, then report
    python scripts/media_setup.py --user                         the same for user-level skills (~/.claude/skills)
    python scripts/media_setup.py --target <project> --check     report only: nothing is installed or changed
    python scripts/media_setup.py --target <project> --smoke     afterwards, prove it end to end (a few minutes):
        a picture of the starter deck, one narrated line, a short keynote film checked by check-film.mjs and by
        video-director's qa_video.py, and a promo-film trailer rendered by Remotion in a scratch copy of the kit
    --no-system      never call winget or brew (a missing ffmpeg is only reported)
    --no-companions  leave the companion skills alone
    --python <exe>   the interpreter the skills call (default: python on Windows, python3 elsewhere)
    --keep           keep the smoke-test folder and print where it is

The video skills are cinematic-keynote (3D keynote decks and their films) and promo-film (Remotion promo films
and trailers). Install them first (python scripts/install.py --target <project> --skill cinematic-keynote,promo-film);
this script works on the skills folder it is given and never copies those two.

What it installs, each only when it is missing:
  companion skills   the vendored packs, copied from the template, and the fetched ones (Remotion's agent
                     skills), downloaded from their repository at the commit pinned in catalog.json
  Playwright         the version cinematic-keynote/package.json pins, into that skill's folder, and its Chromium
  ffmpeg, ffprobe    winget on Windows, brew on macOS; on Linux the package-manager line is printed
  Python packages    edge-tts (the free voice), numpy and Pillow (video-director's scripts/qa_video.py)
Not installed: Remotion (each promo film project installs the version its kit pins with npm install; --smoke does
it once in a scratch copy, which also fills the npm cache), motion.md (its npm package 0.0.1 does not start; the
keynote kit uses its script format), and any key: a Google AI key is reported as present or absent, never shown.
Downloads come from npm, PyPI, the Playwright CDN, winget or brew, and codeload.github.com.
Exit 0 when a deck can be looked at and a film rendered; 1 otherwise.
"""
import argparse
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE_ROOT = os.path.abspath(os.path.join(HERE, ".."))
sys.path.insert(0, HERE)
import companions  # noqa: E402  (scripts/companions.py)

WIN = os.name == "nt"
MAC = sys.platform == "darwin"
FF_HINT = ("winget install --id Gyan.FFmpeg -e" if WIN else "brew install ffmpeg" if MAC else
           "sudo apt install ffmpeg (or your package manager)") + "   (or set FFMPEG and FFPROBE to the two programs)"
PY_PKGS = [("edge_tts", "edge-tts", "the free voice: narrate.mjs and voice.js --provider edge"),
           ("numpy", "numpy", "video-director scripts/qa_video.py"),
           ("PIL", "Pillow", "video-director scripts/qa_video.py")]
ROWS = []


def row(item, status, detail=""):
    ROWS.append((item, status, detail))
    print("%-9s %-28s %s" % (status, item, detail), flush=True)


def exe(name):
    return shutil.which(name) or name


def run(cmd, cwd=None, timeout=900, env=None):
    """(exit code, stdout + stderr). Never raises for a missing program or a timeout."""
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=timeout, env=env)
        return r.returncode, (r.stdout or "") + (r.stderr or "")
    except FileNotFoundError:
        return 127, "%s: not found" % cmd[0]
    except subprocess.TimeoutExpired:
        return 124, "%s: no result within %d s" % (os.path.basename(str(cmd[0])), timeout)


def first(text):
    return next((l.strip() for l in (text or "").splitlines() if l.strip()), "")


def tail(text, n=2):
    lines = [l.strip() for l in (text or "").splitlines() if l.strip()]
    return " | ".join(lines[-n:])[:300]


def read_json(path):
    try:
        with io.open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return None


def seconds_of(path):
    code, out = run([exe("ffprobe"), "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path], timeout=60)
    try:
        return float(first(out)) if code == 0 else 0.0
    except ValueError:
        return 0.0


# --------------------------------------------------------------------------------------------- the steps ---
def node_and_npm():
    code, out = run([exe("node"), "--version"], timeout=30)
    v = first(out)
    ok = code == 0 and v.startswith("v") and int(v[1:].split(".")[0]) >= 18
    row("node", "ok" if ok else "MISSING", v if ok else "Node.js 18 or newer is needed (and npm with it)")
    code, out = run([exe("npm"), "--version"], timeout=60)
    npm_ok = code == 0
    row("npm", "ok" if npm_ok else "MISSING", first(out) if npm_ok else "npm comes with Node.js")
    return ok, npm_ok


def companion_skills(root, used, check):
    packs, _ = companions.load_companions()
    names = companions.packs_used_by(packs, used)
    rows = companions.check(root, names, packs) if check else companions.install(root, names, packs)
    for name, status, detail in rows:
        row("skill " + name, status, detail)
    return all(r[1] == "ok" or r[1] == "installed" for r in rows)


def keynote_playwright(skill, check, npm_ok):
    """The Playwright the skill's package.json pins, in the skill's own folder, and its Chromium."""
    pkg = read_json(os.path.join(skill, "package.json")) or {}
    pin = (pkg.get("dependencies") or {}).get("playwright")
    if not pin:
        row("playwright", "MISSING", "cinematic-keynote has no package.json pin: install the skill again from the template")
        return False
    def have():
        return (read_json(os.path.join(skill, "node_modules", "playwright", "package.json")) or {}).get("version")
    v = have()
    if v != pin and not check and npm_ok:
        code, out = run([exe("npm"), "install", "--no-audit", "--no-fund", "--loglevel=error"], cwd=skill, timeout=1800)
        v = have()
        row("playwright", "installed" if v == pin else "FAILED", ("%s in %s" % (v, skill)) if v == pin else tail(out))
    else:
        row("playwright", "ok" if v == pin else "MISSING", ("%s in the skill's folder" % v) if v == pin else
            "want %s: npm install in %s" % (pin, skill))
    if v != pin:
        return False
    cli = os.path.join(skill, "node_modules", "playwright", "cli.js")
    def chromium():
        code, out = run([exe("node"), "-e", "console.log(require(process.argv[1]).chromium.executablePath())",
                         os.path.join(skill, "node_modules", "playwright")], timeout=60)
        p = first(out) if code == 0 else ""
        return p if p and os.path.exists(p) else None
    exe_path = chromium()
    if not exe_path and not check:
        code, out = run([exe("node"), cli, "install", "chromium"], cwd=skill, timeout=2400)
        exe_path = chromium()
        row("chromium", "installed" if exe_path else "FAILED", exe_path or tail(out))
    else:
        row("chromium", "ok" if exe_path else "MISSING", exe_path or "node %s install chromium" % cli)
    return bool(exe_path)


def ffmpeg(check, no_system):
    def ver(name):
        code, out = run([exe(name), "-version"], timeout=30)
        return first(out)[:72] if code == 0 else None
    ff, fp = ver("ffmpeg"), ver("ffprobe")
    if ff and fp:
        row("ffmpeg", "ok", ff)
        row("ffprobe", "ok", fp)
        return True
    if check or no_system or not ((WIN and shutil.which("winget")) or (MAC and shutil.which("brew"))):
        row("ffmpeg + ffprobe", "MISSING", FF_HINT)
        return False
    cmd = (["winget", "install", "--id", "Gyan.FFmpeg", "-e", "--silent", "--accept-source-agreements",
            "--accept-package-agreements"] if WIN else ["brew", "install", "ffmpeg"])
    code, out = run(cmd, timeout=3600)
    ff, fp = ver("ffmpeg"), ver("ffprobe")
    if ff and fp:
        row("ffmpeg + ffprobe", "installed", ff)
        return True
    row("ffmpeg + ffprobe", "RESTART" if code == 0 else "FAILED",
        "installed: open a new terminal so the PATH has it, then run this again" if code == 0 else tail(out))
    return False


def python_packages(py, check, want_vd):
    code, out = run([exe(py), "--version"], timeout=30)
    if code != 0:
        row("python", "MISSING", "Python 3 is needed for the free voice and video-director's checks (or pass --python)")
        return {}
    row("python", "ok", "%s (%s)" % (first(out), py))
    have = {}
    for mod, pkg, why in PY_PKGS:
        if pkg != "edge-tts" and not want_vd:
            continue
        ok = run([exe(py), "-c", "import " + mod], timeout=60)[0] == 0
        if not ok and not check:
            code, out = run([exe(py), "-m", "pip", "install", "--disable-pip-version-check", pkg], timeout=1200)
            if code != 0 and re.search(r"(?i)permission|access is denied|not writeable", out):
                code, out = run([exe(py), "-m", "pip", "install", "--disable-pip-version-check", "--user", pkg], timeout=1200)
            ok = run([exe(py), "-c", "import " + mod], timeout=60)[0] == 0
            if ok:
                row(pkg, "installed", why)
            elif "externally-managed" in out:
                row(pkg, "FAILED", "this Python is managed by the system: a virtual environment or pipx, then --python")
            else:
                row(pkg, "FAILED", tail(out))
        else:
            row(pkg, "ok" if ok else "MISSING", why if ok else "%s -m pip install %s   (%s)" % (py, pkg, why))
        have[pkg] = ok
    return have


def remotion_and_keys(promo):
    if promo:
        kit = read_json(os.path.join(promo, "assets", "kit", "package.json")) or {}
        v = (kit.get("dependencies") or {}).get("remotion", "?")
        row("remotion", "per film", "%s, pinned in promo-film's kit: npm install in each film project. Free for "
            "individuals and companies of up to three people; a company licence above that" % v)
    names = [k for k in ("GOOGLE_API_KEY", "GOOGLE_API_KEY_2", "GEMINI_API_KEY") if os.environ.get(k, "").strip()]
    row("Google AI key", "found" if names else "none",
        ("%s set, not shown: the directed Gemini voice, the listener, Lyria music" % ", ".join(names)) if names else
        "optional: GOOGLE_API_KEY in the environment (a promo film project also reads .keys/google.txt) for the "
        "directed Gemini voice, the listener and Lyria music; free routes need none")
    return bool(names)


# ------------------------------------------------------------------------------------------------- smoke ---
def smoke(tmp, keynote, promo, vd, py, have, keynote_ok, ff_ok, npm_ok):
    node = exe("node")
    passed = True
    if keynote and keynote_ok and ff_ok:
        scripts = os.path.join(keynote, "scripts")
        deck = os.path.join(tmp, "deck")
        shutil.copytree(os.path.join(keynote, "assets", "kit"), deck)
        shots = os.path.join(tmp, "shots")
        code, out = run([node, os.path.join(scripts, "check-deck.mjs"), deck, "shots", "title:0:1500", "--out", shots],
                        cwd=keynote, timeout=900)
        pics = [f for f in os.listdir(shots) if f.lower().endswith((".jpg", ".jpeg", ".png"))] if os.path.isdir(shots) else []
        ok = code == 0 and bool(pics)
        passed &= ok
        row("smoke: deck picture", "PASS" if ok else "FAIL", ("%d picture(s): %s" % (len(pics), shots)) if ok else tail(out))
        nar = os.path.join(tmp, "narration")
        if have.get("edge-tts"):
            code, out = run([node, os.path.join(scripts, "narrate.mjs"), deck, "--out", nar, "--only", "1"], cwd=keynote, timeout=300)
            wavs = [f for f in os.listdir(nar) if f.endswith(".wav")] if os.path.isdir(nar) else []
            ok = code == 0 and bool(wavs)
            passed &= ok
            row("smoke: narration line", "PASS" if ok else "FAIL",
                "edge-tts spoke one sample line of the starter deck (Microsoft's online service)" if ok else tail(out))
        film = os.path.join(tmp, "film", "film.mp4")
        cmd = [node, os.path.join(scripts, "render-film.mjs"), deck, "--out", film, "--draft", "--from", "title", "--to", "stairs"]
        if os.path.isdir(nar) and any(f.endswith(".wav") for f in os.listdir(nar)):
            cmd += ["--narration", nar, "--subtitles"]
        code, out = run(cmd, cwd=keynote, timeout=3600)
        ok = code == 0 and os.path.exists(film)
        passed &= ok
        row("smoke: keynote film", "PASS" if ok else "FAIL", ("%.1f s, two scenes, draft size: %s" % (seconds_of(film), film)) if ok else tail(out, 3))
        if ok:
            code, out = run([node, os.path.join(scripts, "check-film.mjs"), film, "--size", "960x540", "--fps", "30"], cwd=keynote, timeout=900)
            passed &= code == 0
            row("smoke: check-film.mjs", "PASS" if code == 0 else "FAIL", tail(out, 1))
            if vd and have.get("numpy") and have.get("Pillow"):
                qa = os.path.join(tmp, "film-qa")
                code, out = run([exe(py), os.path.join(vd, "scripts", "qa_video.py"), film, "--out", qa], timeout=900)
                rep = read_json(os.path.join(qa, "report.json"))
                levels = [c.get("level") for c in (rep or {}).get("checks", [])]
                ok = code in (0, 1) and rep is not None
                passed &= ok
                row("smoke: video-director qa", "PASS" if ok else "FAIL",
                    ("it ran: %d PASS, %d WARN, %d FAIL on the draft (findings about the film, not the tool)" %
                     (levels.count("PASS"), levels.count("WARN"), levels.count("FAIL"))) if ok else tail(out))
    elif keynote:
        row("smoke: keynote", "SKIPPED", "Playwright, Chromium or ffmpeg is missing")
    if promo and npm_ok and ff_ok:
        film_dir = os.path.join(tmp, "promo")
        shutil.copytree(os.path.join(promo, "assets", "kit"), film_dir, ignore=shutil.ignore_patterns("node_modules", "out"))
        code, out = run([exe("npm"), "install", "--no-audit", "--no-fund", "--loglevel=error"], cwd=film_dir, timeout=3600)
        if code != 0:
            row("smoke: promo npm install", "FAIL", tail(out, 3))
            return False
        steps = [("sounds", ["tools/sfx.js"]), ("music bed", ["tools/music.js", "bed", "dark"]),
                 ("silent voice", ["tools/voice.js", "example-trailer", "--provider", "silent"]),
                 ("build", ["tools/build.js", "example-trailer"]), ("render", ["tools/render.js", "example-trailer", "--draft"])]
        for label, cmd in steps:
            code, out = run([node] + cmd, cwd=film_dir, timeout=3600)
            if code != 0:
                row("smoke: promo " + label, "FAIL", tail(out, 3))
                return False
        mp4 = os.path.join(film_dir, "out", "example-trailer", "example-trailer-draft.mp4")
        ok = os.path.exists(mp4)
        v = (read_json(os.path.join(film_dir, "node_modules", "remotion", "package.json")) or {}).get("version", "?")
        row("smoke: promo-film trailer", "PASS" if ok else "FAIL",
            ("%.1f s, Remotion %s, draft: %s" % (seconds_of(mp4), v, mp4)) if ok else "no film in out/example-trailer")
        passed &= ok
    elif promo:
        row("smoke: promo-film", "SKIPPED", "npm or ffmpeg is missing")
    return passed


# -------------------------------------------------------------------------------------------------- main ---
def main():
    for stream in (sys.stdout, sys.stderr):      # a Windows console cannot print every character: never crash on one
        try:
            stream.reconfigure(errors="replace")
        except (AttributeError, ValueError):
            pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--target", help="project root (its .claude/skills folder)")
    ap.add_argument("--user", action="store_true", help="user-level skills (~/.claude/skills)")
    ap.add_argument("--check", action="store_true", help="report only; install nothing")
    ap.add_argument("--smoke", action="store_true", help="afterwards render real films in a scratch folder")
    ap.add_argument("--keep", action="store_true", help="keep the smoke-test folder")
    ap.add_argument("--no-system", action="store_true", help="never call winget or brew")
    ap.add_argument("--no-companions", action="store_true", help="leave the companion skills alone")
    ap.add_argument("--python", help="the Python the skills call (default: python on Windows, python3 elsewhere)")
    args = ap.parse_args()
    if args.user:
        root = os.path.join(os.path.expanduser("~"), ".claude", "skills")
    elif args.target:
        root = os.path.join(os.path.abspath(args.target), ".claude", "skills")
    else:
        sys.exit("--target <project> or --user is required")
    skill = lambda n: os.path.join(root, n) if os.path.isfile(os.path.join(root, n, "SKILL.md")) else None
    keynote, promo = skill("cinematic-keynote"), skill("promo-film")
    if not (keynote or promo):
        sys.exit("no video skill in %s: install them first, for example\n  python %s --target <project> --skill "
                 "cinematic-keynote,promo-film" % (root, os.path.join(TEMPLATE_ROOT, "scripts", "install.py")))
    py = args.python or ("python" if WIN else "python3")
    print("Video toolchain for %s (%s)\n" % (root, "check only" if args.check else "install what is missing"))

    node_ok, npm_ok = node_and_npm()
    comp_ok = True
    if not args.no_companions:
        comp_ok = companion_skills(root, [n for n, p in (("cinematic-keynote", keynote), ("promo-film", promo)) if p], args.check)
    vd = skill("video-director")
    keynote_ok = keynote_playwright(keynote, args.check, npm_ok) if keynote and node_ok else False
    ff_ok = ffmpeg(args.check, args.no_system)
    have = python_packages(py, args.check, bool(vd))
    key = remotion_and_keys(promo)

    smoke_ok = None
    if args.smoke and not args.check:
        tmp = tempfile.mkdtemp(prefix="media-smoke-")
        print("\nSmoke test in %s" % tmp)
        try:
            smoke_ok = smoke(tmp, keynote, promo, vd, py, have, keynote_ok, ff_ok, npm_ok)
        finally:
            if args.keep:
                print("kept: %s" % tmp)
            else:
                companions.rmtree(tmp)

    ready = node_ok and ff_ok and (keynote_ok if keynote else npm_ok)
    voices = [v for v, ok in (("edge", have.get("edge-tts")), ("google", key)) if ok]
    print("")
    if keynote:
        print("keynote decks and films (cinematic-keynote): %s" % ("yes" if keynote_ok and ff_ok else "no"))
    if promo:
        print("promo films and trailers (promo-film):       %s" % ("yes, after npm install in the film project" if npm_ok and ff_ok else "no"))
    print("narration voices:                            %s" % (", ".join(voices) or "none installed: silent stand-ins or recorded files"))
    print("companion skills:                            %s" % ("skipped" if args.no_companions else "all present" if comp_ok else "not all present (see above)"))
    if smoke_ok is not None:
        print("smoke test:                                  %s" % ("PASS" if smoke_ok else "FAIL"))
    print("\n%s" % ("READY" if ready and smoke_ok is not False else "NOT READY"))
    return 0 if ready and smoke_ok is not False else 1


if __name__ == "__main__":
    sys.exit(main())
