#!/usr/bin/env python3

import argparse
import importlib.metadata
import re
import shutil
import subprocess
import sys
import time

from datetime import datetime
from pathlib import Path


VERSION = "0.12.2"
SUPPORTED = "9.0.0"

ROOT = Path(__file__).resolve().parent
HOME = Path.home()

DATA = HOME / "photobooth-data"
PLUGIN = DATA / "plugins/photoboothdesigner"
USERDATA = DATA / "photobooth-designer"

SERVICE = "photobooth-app.service"

BACKUPS = HOME / "photobooth-designer-backups"

ROUTE = (
    "{name:`photobooth-designer`,"
    "path:`photobooth-designer`,"
    "component:()=>import("
    "`./AdminPhotoboothDesignerPage.js`)},"
)

ROUTE_ANCHOR = (
    "{path:`logs`,component:()=>G("
    "()=>import(`./AdminLogsPage-BrUUYoYs.js`)"
)

PY_MARKERS = re.compile(
    r"(?m)^[ \t]*# BEGIN PHOTOBOOTH DESIGNER"
    r"[ \t]*\n.*?"
    r"^[ \t]*# END PHOTOBOOTH DESIGNER[ \t]*\n?",
    re.S | re.M
)

JS_MARKERS = re.compile(
    r"/\* BEGIN PHOTOBOOTH DESIGNER \*/"
    r".*?"
    r"/\* END PHOTOBOOTH DESIGNER \*/",
    re.S
)


def run(*args, **kwargs):
    return subprocess.run(
        [str(arg) for arg in args],
        check=True,
        **kwargs
    )


def service(action):
    run("systemctl", "--user", action, SERVICE)


def detect_python():

    result = run(
        "systemctl", "--user", "show",
        SERVICE, "-p", "ExecStart", "--value",
        capture_output=True,
        text=True
    )

    match = re.search(r"path=([^ ;]+)", result.stdout)

    if not match:
        raise RuntimeError(
            "Photobooth-Dienst nicht erkannt."
        )

    python = Path(match.group(1))

    if not python.name.startswith("python"):
        launcher = python.resolve()

        with launcher.open("rb") as f:
            first = f.readline(4096).decode(
                "utf-8", errors="replace"
            ).strip()

        if first.startswith("#!"):
            python = Path(first[2:].strip())

    if not python.is_file() or not python.name.startswith("python"):
        raise RuntimeError(
            "Photobooth-Python nicht erkannt."
        )

    return python


def locate():

    python = detect_python()

    print(f"Photobooth-Python: {python}")

    result = run(
        python,
        "-c",
        "import sysconfig; "
        "print(sysconfig.get_paths()['purelib'])",
        capture_output=True,
        text=True
    )

    site = Path(result.stdout.strip())

    print(f"Site-Packages: {site}")

    version = run(
        python,
        "-c",
        "from importlib.metadata import version; "
        "print(version('photobooth-app'))",
        capture_output=True,
        text=True
    ).stdout.strip()

    if version != SUPPORTED:
        raise RuntimeError(
            f"Photobooth {version} wird nicht unterstützt. "
            f"Erforderlich: {SUPPORTED}"
        )

    assets = site / "web/frontend/assets"

    paths = {
        "application":
            site / "photobooth/application.py",

        "api":
            site / "photobooth/routers/api_admin/__init__.py",

        "admin":
            assets / "AdminConfigPage-C6cZa9kQ.js",

        "index":
            assets / "index-o8tcM5MT.js",

        "page":
            assets / "AdminPhotoboothDesignerPage.js"
    }

    for key in ("application", "api", "admin", "index"):
        if not paths[key].is_file():
            raise RuntimeError(
                f"Datei fehlt: {paths[key]}"
            )

    if not (
        assets / "runtime-core.esm-bundler-DTnvIjeT.js"
    ).is_file():
        raise RuntimeError(
            "Inkompatibles Photobooth-Frontend."
        )

    if not (assets / "auth-CyfwoILm.js").is_file():
        raise RuntimeError(
            "Inkompatibles Authentifizierungsmodul."
        )

    return paths


def strip_patch(text, pattern):

    cleaned, count = pattern.subn("", text)

    if count > 1:
        raise RuntimeError(
            "Mehrfach vorhandener Designer-Patch."
        )

    if (
        "BEGIN PHOTOBOOTH DESIGNER" in cleaned
        or "END PHOTOBOOTH DESIGNER" in cleaned
    ):
        raise RuntimeError(
            "Unvollständiger Designer-Patch."
        )

    return cleaned


def prepare(paths, installing):

    changes = {}

    application = strip_patch(
        paths["application"].read_text(),
        PY_MARKERS
    )

    api = strip_patch(
        paths["api"].read_text(),
        PY_MARKERS
    )

    admin = strip_patch(
        paths["admin"].read_text(),
        JS_MARKERS
    )

    index = paths["index"].read_text()

    if index.count(ROUTE) > 1:
        raise RuntimeError(
            "Designer-Route mehrfach vorhanden."
        )

    index = index.replace(ROUTE, "")

    if "AdminPhotoboothDesignerPage.js" in index:
        raise RuntimeError(
            "Unbekannte Designer-Routendefinition."
        )

    if installing:

        anchor = "    # serve the spa #"

        if application.count(anchor) != 1:
            raise RuntimeError(
                "Application-Patchposition unbekannt."
            )

        application = application.replace(
            anchor,
            (ROOT / "patches/application.txt")
                .read_text().rstrip()
            + "\n\n"
            + anchor
        )

        api = (
            api.rstrip()
            + "\n\n"
            + (ROOT / "patches/api_admin.txt")
                .read_text().strip()
            + "\n"
        )

        admin = (
            admin.rstrip()
            + "\n\n"
            + (ROOT / "patches/admin_config.txt")
                .read_text().strip()
            + "\n"
        )

        if index.count(ROUTE_ANCHOR) != 1:
            raise RuntimeError(
                "Frontend-Patchposition unbekannt."
            )

        index = index.replace(
            ROUTE_ANCHOR,
            ROUTE + ROUTE_ANCHOR
        )

        changes[paths["page"]] = (
            ROOT / "photoboothdesigner/frontend/"
            "AdminPhotoboothDesignerPage.js"
        ).read_text()

    else:
        changes[paths["page"]] = None

    compile(application, str(paths["application"]), "exec")
    compile(api, str(paths["api"]), "exec")

    changes[paths["application"]] = application
    changes[paths["api"]] = api
    changes[paths["admin"]] = admin
    changes[paths["index"]] = index

    return changes


def backup(paths):

    stamp = datetime.now().strftime(
        "%Y%m%d-%H%M%S-%f"
    )

    directory = BACKUPS / stamp
    directory.mkdir(parents=True, mode=0o700)

    for key, path in paths.items():
        if path.exists():
            shutil.copy2(path, directory / key)

    if PLUGIN.exists():
        shutil.copytree(
            PLUGIN,
            directory / "plugin"
        )

    print("Sicherung:", directory)

    return directory


def restore(paths, directory):

    for key, path in paths.items():

        source = directory / key

        if source.exists():
            shutil.copy2(source, path)
        else:
            path.unlink(missing_ok=True)

    if PLUGIN.exists():
        shutil.rmtree(PLUGIN)

    source = directory / "plugin"

    if source.exists():
        shutil.copytree(source, PLUGIN)


def check_service():

    time.sleep(5)

    run(
        "systemctl", "--user",
        "is-active", "--quiet", SERVICE
    )


def execute(installing):

    paths = locate()
    changes = prepare(paths, installing)

    if installing:

        source = ROOT / "photoboothdesigner"

        if not (source / "editor/index.html").is_file():
            raise RuntimeError(
                "Designer-Editor fehlt."
            )

        for file in source.glob("*.py"):
            compile(
                file.read_text(),
                str(file),
                "exec"
            )

    print("Kompatibilitätsprüfung erfolgreich.")

    directory = backup(paths)

    service("stop")

    try:

        if installing:

            USERDATA.mkdir(
                parents=True,
                exist_ok=True
            )

            for name in ("projects", "fonts"):
                (USERDATA / name).mkdir(
                    mode=0o700,
                    exist_ok=True
                )

            PLUGIN.parent.mkdir(
                parents=True,
                exist_ok=True
            )

            if PLUGIN.exists():
                shutil.rmtree(PLUGIN)

            shutil.copytree(
                ROOT / "photoboothdesigner",
                PLUGIN,
                ignore=shutil.ignore_patterns(
                    "*.bak*",
                    "__pycache__",
                    "*.pyc"
                )
            )

        for path, content in changes.items():

            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_text(content)

        if not installing and PLUGIN.exists():
            shutil.rmtree(PLUGIN)

        service("start")
        check_service()

    except BaseException:

        print(
            "Fehler – vorheriger Zustand "
            "wird wiederhergestellt.",
            file=sys.stderr
        )

        service("stop")
        restore(paths, directory)
        service("start")
        check_service()

        raise

    if installing:
        print(
            f"Photobooth Designer {VERSION} installiert."
        )
    else:
        print("Photobooth Designer deinstalliert.")

    print("Projekte und Schriften wurden erhalten.")
    print("Photobooth-Dienst ist aktiv.")


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "action",
        choices=["install", "uninstall", "check"]
    )

    args = parser.parse_args()

    if args.action == "check":

        paths = locate()
        prepare(paths, True)
        prepare(paths, False)

        print("OK - Photobooth-Version")
        print("OK - Python-Patchpositionen")
        print("OK - Frontend-Patchpositionen")
        print("OK - Installationsplanung")
        print("OK - Deinstallationsplanung")
        print("Keine Systemdateien verändert.")

        return

    execute(args.action == "install")


if __name__ == "__main__":
    main()
