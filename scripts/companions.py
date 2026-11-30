#!/usr/bin/env python3
"""Companion skills: the outside skill sets that the template's video skills work with.

    python scripts/companions.py list
    python scripts/companions.py install --target <project> [--pack a,b] [--used-by skill,skill] [--offline] [--force]
    python scripts/companions.py install --user [...]                 # ~/.claude/skills
    python scripts/companions.py check --target <project> | --user
    python scripts/companions.py vendor <pack> [--commit <40-char sha>]   # maintainers: refresh a pack in this template

catalog.json -> "companions" names every pack: its repository, the commit it is pinned to, its licence, the folder
in the repository that holds the skill folders, the skills it brings and the template skills that use it.

  vendored  the licence allows copies: the skill folders live in this template (.claude/skills/<name>), each with the
            repository's LICENSE and an UPSTREAM.json (repository, commit, the sha256 of every file).
  fetched   no licence that allows copies: never stored in the template. `install` downloads the folder from the
            repository at the pinned commit (one archive from codeload.github.com) and writes the same UPSTREAM.json.

Nothing is ever taken from a branch head: a pack moves to another commit only by a deliberate step
(`vendor <pack> --commit <sha>` for a vendored pack, an edit of its "commit" in catalog.json for a fetched one).
A folder of the same name that this script did not write (it has no UPSTREAM.json) is kept unless --force.
Python standard library only. Exit code 1 when something failed (install) or is not as pinned (check).
"""
import argparse
import hashlib
import io
import json
import os
import re
import shutil
import sys
import tarfile
import tempfile
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE_ROOT = os.path.abspath(os.path.join(HERE, ".."))
CATALOG_PATH = os.path.join(TEMPLATE_ROOT, "catalog.json")
TEMPLATE_SKILLS = os.path.join(TEMPLATE_ROOT, ".claude", "skills")
ARCHIVE = "https://codeload.github.com/{repo}/tar.gz/{commit}"
MAX_ARCHIVE = 200 * 1024 * 1024
TEXT_EXT = {".md", ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".json", ".yaml", ".yml", ".sh", ".txt", ".csv",
            ".html", ".css", ".svg", ".geojson", ".toml", ".ini"}
OWN_FILES = ("UPSTREAM.json", "LICENSE")
IGNORED_DIRS = {"node_modules", "__pycache__", ".git"}


# ------------------------------------------------------------------------------------------------ catalog ---
def load_companions():
    """(packs {name: entry}, the whole catalog). Keys starting with "_" are notes, not packs."""
    with io.open(CATALOG_PATH, "r", encoding="utf-8") as fh:
        cat = json.load(fh)
    packs = {k: dict(v, _name=k) for k, v in (cat.get("companions") or {}).items() if not k.startswith("_")}
    return packs, cat


def packs_used_by(packs, skills, everything=False):
    return [n for n, p in packs.items() if everything or any(s in skills for s in p.get("used_by", []))]


def select(packs, names_csv=None, used_by_csv=None):
    if names_csv:
        names = [n.strip() for n in names_csv.split(",") if n.strip()]
        for n in names:
            if n not in packs:
                sys.exit("unknown pack: %s (packs: %s)" % (n, ", ".join(packs)))
        return names
    if used_by_csv:
        return packs_used_by(packs, [s.strip() for s in used_by_csv.split(",") if s.strip()])
    return list(packs)


# ------------------------------------------------------------------------------------------------- files ---
def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def manifest_of(folder):
    """{relative path: sha256} of every file except this script's own (UPSTREAM.json, LICENSE), sorted."""
    out = {}
    for dirpath, dirnames, filenames in os.walk(folder):
        dirnames[:] = [d for d in dirnames if d not in IGNORED_DIRS]
        for f in filenames:
            p = os.path.join(dirpath, f)
            rel = os.path.relpath(p, folder).replace("\\", "/")
            if rel not in OWN_FILES:
                out[rel] = sha256(p)
    return dict(sorted(out.items()))


def read_upstream(folder):
    p = os.path.join(folder, "UPSTREAM.json")
    if not os.path.exists(p):
        return None
    try:
        with io.open(p, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except ValueError:
        return {}


def state(folder, pack):
    """'missing' | 'foreign' | 'other commit <sha>' | 'changed: <n> file(s)' | 'ok'."""
    if not os.path.isfile(os.path.join(folder, "SKILL.md")):
        return "missing"
    up = read_upstream(folder)
    if up is None:
        return "foreign"
    if up.get("commit") != pack["commit"]:
        return "other commit %s" % str(up.get("commit"))[:7]
    have, want = manifest_of(folder), up.get("files") or {}
    bad = [f for f, h in want.items() if have.get(f) != h] + [f for f in have if f not in want]
    return ("changed: %d file(s)" % len(bad)) if bad else "ok"


def rmtree(path):
    def retry(func, p, _exc):          # read-only files on Windows
        try:
            os.chmod(p, 0o700)
            func(p)
        except OSError:
            pass
    if os.path.exists(path):
        if sys.version_info >= (3, 12):
            shutil.rmtree(path, onexc=retry)
        else:
            shutil.rmtree(path, onerror=retry)


def replace_folder(src, dest):
    if os.path.exists(dest):
        rmtree(dest)
    shutil.copytree(src, dest, ignore=shutil.ignore_patterns(*IGNORED_DIRS))


def normalize(rel, data):
    """Text files are stored with LF line endings and no BOM (the template's .gitattributes keeps them LF)."""
    if os.path.splitext(rel)[1].lower() in TEXT_EXT or os.path.basename(rel).upper().startswith("LICENSE"):
        if data.startswith(b"\xef\xbb\xbf"):
            data = data[3:]
        data = data.replace(b"\r\n", b"\n")
    return data


# ---------------------------------------------------------------------------------------------- download ---
def download(repo, commit, dest_dir):
    """The repository's archive at `commit`, saved in dest_dir. Returns (path, bytes)."""
    url = ARCHIVE.format(repo=repo, commit=commit)
    path = os.path.join(dest_dir, "archive.tar.gz")
    req = urllib.request.Request(url, headers={"User-Agent": "qa-harness-template-companions"})
    size = 0
    with urllib.request.urlopen(req, timeout=120) as resp, open(path, "wb") as fh:
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            size += len(chunk)
            if size > MAX_ARCHIVE:
                raise OSError("%s is larger than %d MB; refused" % (url, MAX_ARCHIVE >> 20))
            fh.write(chunk)
    return path, size


def extract(archive, pack, out_root):
    """Writes each skill folder of the pack to out_root/<skill>. Returns ({skill: files}, root licence bytes|None).
    Only regular files under <path>/<skill>/ are taken; anything that would leave the folder is refused."""
    base = (pack.get("path") or "").strip("/")
    want = {name: (base + "/" if base else "") + name + "/" for name in pack["skills"]}
    count = {name: 0 for name in pack["skills"]}
    licence = None
    with tarfile.open(archive, "r:gz") as tf:
        for m in tf:
            parts = m.name.split("/", 1)          # "<repo>-<sha>/<path in the repository>"
            if len(parts) < 2 or not parts[1]:
                continue
            rel = parts[1]
            if rel in ("LICENSE", "LICENSE.md", "LICENSE.txt") and m.isfile():
                licence = tf.extractfile(m).read()
                continue
            for name, prefix in want.items():
                if not rel.startswith(prefix):
                    continue
                sub = rel[len(prefix):]
                if not sub or m.isdir():
                    break
                if not m.isfile():
                    raise OSError("refused %s: only regular files are taken from an archive" % m.name)
                norm = os.path.normpath(sub)
                if os.path.isabs(norm) or norm == ".." or norm.startswith(".." + os.sep):
                    raise OSError("refused %s: the path leaves the skill folder" % m.name)
                if norm.replace("\\", "/") == "UPSTREAM.json":
                    raise OSError("refused %s: UPSTREAM.json is this script's own file" % m.name)
                dest = os.path.join(out_root, name, norm)
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with open(dest, "wb") as fh:
                    fh.write(normalize(sub, tf.extractfile(m).read()))
                count[name] += 1
                break
    missing = [n for n in pack["skills"] if not os.path.isfile(os.path.join(out_root, n, "SKILL.md"))]
    if missing:
        raise OSError("the archive at %s has no skill folder for %s (looked under '%s/')"
                      % (pack["commit"][:7], ", ".join(missing), base))
    return count, licence


def stamp(folder, name, pack, licence):
    """Adds the licence (when the pack has one and the folder does not) and UPSTREAM.json."""
    if licence and not os.path.exists(os.path.join(folder, "LICENSE")):
        with open(os.path.join(folder, "LICENSE"), "wb") as fh:
            fh.write(normalize("LICENSE", licence))
    base = (pack.get("path") or "").strip("/")
    up = {
        "pack": pack["_name"],
        "repository": "https://github.com/%s" % pack["repo"],
        "commit": pack["commit"],
        "path": (base + "/" if base else "") + name,
        "license": pack["license"],
        "kind": pack["kind"],
        "note": "Written by scripts/companions.py. Every file below is the repository's own at that commit; text "
                "files are stored with LF line endings and no BOM. Do not edit them here: a changed file is reported "
                "by `companions.py check` and by the template's validator.",
        "files": manifest_of(folder),
    }
    with io.open(os.path.join(folder, "UPSTREAM.json"), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(up, fh, indent=1)
        fh.write("\n")


# ------------------------------------------------------------------------------------------------ commands ---
def install(root, names, packs, offline=False, force=False):
    """Installs the packs' skills into root (a .claude/skills folder). Returns [(skill, status, detail)]."""
    rows = []
    os.makedirs(root, exist_ok=True)
    is_template = os.path.normcase(os.path.abspath(root)) == os.path.normcase(os.path.abspath(TEMPLATE_SKILLS))
    for pname in names:
        pack = packs[pname]
        at = "%s @ %s" % (pack["repo"], pack["commit"][:7])
        fetch = []
        for name in pack["skills"]:
            dest = os.path.join(root, name)
            st = state(dest, pack)
            if st == "ok":
                rows.append((name, "ok", at))
                continue
            if st == "foreign" and not force:
                rows.append((name, "kept", "a folder of that name that this script did not write; --force replaces it"))
                continue
            if pack["kind"] == "fetched":
                fetch.append(name)
                continue
            if is_template:
                rows.append((name, "FAILED", "the template's own copy is %s: python scripts/companions.py vendor %s" % (st, pname)))
                continue
            src_state = state(os.path.join(TEMPLATE_SKILLS, name), pack)
            if src_state != "ok":
                rows.append((name, "FAILED", "the template's copy is %s: python scripts/companions.py vendor %s" % (src_state, pname)))
                continue
            replace_folder(os.path.join(TEMPLATE_SKILLS, name), dest)
            rows.append((name, "installed", "copied from the template (%s)" % at))
        if not fetch:
            continue
        if offline:
            rows += [(n, "to fetch", "not stored in the template (%s): python scripts/media_setup.py downloads it, %s" % (pack["license"].split(":")[0], at)) for n in fetch]
            continue
        tmp = tempfile.mkdtemp(prefix="companion-")
        try:
            archive, size = download(pack["repo"], pack["commit"], tmp)
            out = os.path.join(tmp, "skills")
            extract(archive, dict(pack, skills=fetch), out)
            for name in fetch:
                stamp(os.path.join(out, name), name, pack, None)
                replace_folder(os.path.join(out, name), os.path.join(root, name))
                rows.append((name, "installed", "fetched %s (archive %d KB)" % (at, size >> 10)))
        except (OSError, urllib.error.URLError, tarfile.TarError) as e:
            rows += [(n, "FAILED", "download from %s: %s" % (at, e)) for n in fetch]
        finally:
            rmtree(tmp)
    return rows


def check(root, names, packs):
    rows = []
    for pname in names:
        pack = packs[pname]
        for name in pack["skills"]:
            st = state(os.path.join(root, name), pack)
            rows.append((name, "ok" if st == "ok" else st.split(":")[0].upper() if st != "foreign" else "FOREIGN",
                         "%s @ %s%s" % (pack["repo"], pack["commit"][:7], "" if st == "ok" else "  (%s)" % st)))
    return rows


def vendor(pname, packs, commit=None):
    """Maintainers: (re)writes a vendored pack in this template at its pinned commit, or at --commit (and pins it)."""
    if pname not in packs:
        sys.exit("unknown pack: %s (packs: %s)" % (pname, ", ".join(packs)))
    pack = packs[pname]
    if pack["kind"] != "vendored":
        sys.exit("%s is a fetched pack: %s. It is never copied into the template." % (pname, pack["license"]))
    new = commit or pack["commit"]
    if not re.fullmatch(r"[0-9a-f]{40}", new):
        sys.exit("--commit takes a full 40-character commit SHA (never a branch name)")
    pack = dict(pack, commit=new)
    tmp = tempfile.mkdtemp(prefix="vendor-")
    try:
        archive, size = download(pack["repo"], new, tmp)
        out = os.path.join(tmp, "skills")
        count, licence = extract(archive, pack, out)
        if not licence:
            sys.exit("%s @ %s has no LICENSE at the repository root: a pack without a licence must stay 'fetched'" % (pack["repo"], new[:7]))
        for name in pack["skills"]:
            stamp(os.path.join(out, name), name, pack, licence)
            replace_folder(os.path.join(out, name), os.path.join(TEMPLATE_SKILLS, name))
            print("vendored  %-28s %3d file(s)  %s @ %s" % (name, count[name], pack["repo"], new[:7]))
        print("archive: %d KB" % (size >> 10))
    finally:
        rmtree(tmp)
    old = packs[pname]["commit"]
    if new != old:
        with io.open(CATALOG_PATH, "r", encoding="utf-8") as fh:
            text = fh.read()
        if text.count(old) != 1:
            sys.exit("catalog.json: expected the old commit of %s exactly once" % pname)
        with io.open(CATALOG_PATH, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text.replace(old, new))
        print("catalog.json: %s is now pinned to %s" % (pname, new))
    print("next: python scripts/validate.py --fix-catalog-doc && python scripts/validate.py")


def print_rows(rows):
    for name, status, detail in rows:
        print("%-9s %-28s %s" % (status, name, detail))


def main():
    for stream in (sys.stdout, sys.stderr):      # a Windows console (cp1252) cannot print every character: never crash on one
        try:
            stream.reconfigure(errors="replace")
        except (AttributeError, ValueError):
            pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("command", choices=["list", "install", "check", "vendor"])
    ap.add_argument("pack", nargs="?", help="vendor: the pack to refresh")
    ap.add_argument("--target", help="project root: its .claude/skills folder")
    ap.add_argument("--user", action="store_true", help="~/.claude/skills")
    ap.add_argument("--pack", dest="packs", help="comma-separated packs (default: every pack)")
    ap.add_argument("--used-by", help="comma-separated template skills: only the packs they use")
    ap.add_argument("--offline", action="store_true", help="install: copy vendored packs only, download nothing")
    ap.add_argument("--force", action="store_true", help="install: replace a same-named folder this script did not write")
    ap.add_argument("--commit", help="vendor: move the pack to this commit and pin it in catalog.json")
    args = ap.parse_args()
    packs, _ = load_companions()
    if not packs:
        sys.exit("catalog.json lists no companions")
    if args.command == "list":
        for n, p in packs.items():
            print("%-16s %-9s %s @ %s  licence: %s" % (n, p["kind"], p["repo"], p["commit"][:7], p["license"]))
            print("%-16s skills: %s" % ("", ", ".join(p["skills"])))
            print("%-16s used by: %s%s" % ("", ", ".join(p.get("used_by", [])), ("  |  " + p["why"]) if p.get("why") else ""))
        return 0
    if args.command == "vendor":
        if not args.pack:
            sys.exit("vendor <pack>: one of %s" % ", ".join(n for n, p in packs.items() if p["kind"] == "vendored"))
        vendor(args.pack, packs, args.commit)
        return 0
    if args.user:
        root = os.path.join(os.path.expanduser("~"), ".claude", "skills")
    elif args.target:
        root = os.path.join(os.path.abspath(args.target), ".claude", "skills")
    else:
        sys.exit("--target <project> or --user is required")
    names = select(packs, args.packs, args.used_by)
    if args.command == "install":
        rows = install(root, names, packs, offline=args.offline, force=args.force)
        print_rows(rows)
        return 1 if any(r[1] == "FAILED" for r in rows) else 0
    rows = check(root, names, packs)
    print_rows(rows)
    return 0 if all(r[1] == "ok" for r in rows) else 1


if __name__ == "__main__":
    sys.exit(main())
