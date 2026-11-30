#!/usr/bin/env python3
"""List the pinned MCP server packages and, on request, compare them with the registry.

    python scripts/check_deps.py            # offline: every npx server must carry an exact version (no @latest)
    python scripts/check_deps.py --online   # also asks npm for the newest published version (network)

Exit 1 when a server is unpinned. Drift (a newer version exists) is reported, never fatal: bumping a pin is a
deliberate step (docs/upgrading.md -> Bumping pinned MCP versions). Also reports the video skills' pins
(docs/media-toolchain.md): the Playwright versions of demo-creator, cinematic-keynote and the promo-film kit (one
Chromium build serves them all only when they agree), the Remotion packages of the promo-film kit (which must all
have one version), and the commits the companion skills are pinned to.
"""
import io
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))


def pins():
    tpl = json.load(io.open(os.path.join(ROOT, ".mcp.json.template"), encoding="utf-8"))
    out = []
    for name, srv in tpl["mcpServers"].items():
        args = srv.get("args", [])
        if srv.get("command") not in ("npx", "cmd") and "npx" not in args:
            continue
        pkg = next((a for a in args if not a.startswith("-") and a not in ("/c", "npx")), "")
        m = re.match(r"^(@?[^@]+)@(.+)$", pkg)
        out.append((name, m.group(1) if m else pkg, m.group(2) if m else None, srv.get("_tested", "")))
    return out


def media_pins():
    """The video skills' pins: Playwright (one Chromium build should serve all), Remotion, the companion commits."""
    sk = os.path.join(ROOT, ".claude", "skills")

    def text(*parts):
        f = os.path.join(sk, *parts)
        return io.open(f, encoding="utf-8").read() if os.path.exists(f) else ""
    pw = {}
    m = re.search(r"const PW = '(\d+\.\d+\.\d+)'", text("demo-creator", "scripts", "setup.js"))
    if m:
        pw["demo-creator/scripts/setup.js"] = m.group(1)
    try:
        pw["cinematic-keynote/package.json"] = json.loads(text("cinematic-keynote", "package.json"))["dependencies"]["playwright"]
    except (ValueError, KeyError):
        pass
    m = re.search(r"playwright@(\d+\.\d+\.\d+)", text("promo-film", "assets", "kit", "tools", "doctor.js"))
    if m:
        pw["promo-film/assets/kit/tools/doctor.js"] = m.group(1)
    print("\nPlaywright pins (the Browser MCP pins @playwright/mcp separately):")
    for where, v in pw.items():
        print("  %-40s %s" % (where, v))
    if len(set(pw.values())) > 1:
        print("  <- the pins differ: each version downloads its own Chromium build")
    try:
        kit = json.loads(text("promo-film", "assets", "kit", "package.json"))["dependencies"]
        rem = {k: v for k, v in kit.items() if k == "remotion" or k.startswith("@remotion/")}
        print("Remotion in the promo-film kit: %s%s" % (", ".join("%s %s" % kv for kv in sorted(rem.items())),
              "" if len(set(rem.values())) == 1 else "  <- every @remotion package must have the same version"))
    except (ValueError, KeyError):
        pass
    try:
        comp = json.load(io.open(os.path.join(ROOT, "catalog.json"), encoding="utf-8")).get("companions", {})
        print("Companion skills: %s" % ", ".join("%s (%s) @ %s" % (n, c["kind"], c["commit"][:7])
                                               for n, c in comp.items() if not n.startswith("_")))
    except (ValueError, KeyError, OSError):
        pass


def main():
    online = "--online" in sys.argv
    bad = 0
    print("%-24s %-44s %-10s %-10s %s" % ("server", "package", "pinned", "registry", "tested"))
    for name, pkg, ver, tested in pins():
        latest = ""
        if online:
            r = subprocess.run(["npm", "view", pkg, "version"], capture_output=True, text=True, shell=(os.name == "nt"))
            latest = (r.stdout or "").strip() or "?"
        flag = ""
        if not ver or ver == "latest":
            flag = "  <- UNPINNED"
            bad += 1
        elif online and latest not in ("", "?") and latest != ver:
            flag = "  <- newer version published"
        print("%-24s %-44s %-10s %-10s %s%s" % (name, pkg, ver or "-", latest or "(offline)", tested[:40], flag))
    media_pins()
    print("\n%s" % ("OK: every npx server is pinned" if not bad else "%d unpinned server(s)" % bad))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())