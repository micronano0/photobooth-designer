#!/usr/bin/env python3

import argparse
import importlib.metadata
import re
import shutil
import subprocess
import sys
import time
import urllib.request
import urllib.error

from datetime import datetime
from pathlib import Path


VERSION = "0.12.3"
SUPPORTED = "9.0.0"

ROOT = Path(__file__).resolve().parent
HOME = Path.home()

SERVICE = "photobooth-app.service"

DATA = None
PLUGIN = None
USERDATA = None
BACKUPS = None


def configure_environment(service_name):
    global SERVICE, DATA, PLUGIN, USERDATA, BACKUPS

    SERVICE = service_name

    result = run(
        "systemctl", "--user", "show",
        SERVICE, "-p", "WorkingDirectory", "--value",
        capture_output=True,
        text=True
    )

    directory = result.stdout.strip()

    if not directory or not Path(directory).is_absolute():
        raise RuntimeError(
            "Photobooth-Datenverzeichnis nicht erkannt."
        )

    DATA = Path(directory).resolve()

    if not (DATA / "config/config.json").is_file():
        raise RuntimeError(
            f"Keine Photobooth-Konfiguration in {DATA}"
        )

    PLUGIN = DATA / "plugins/photoboothdesigner"
    USERDATA = DATA / "photobooth-designer"
    BACKUPS = DATA / "backup/photobooth-designer"

    print(f"Dienst: {SERVICE}")
    print(f"Datenverzeichnis: {DATA}")
    print(f"Plugin-Verzeichnis: {PLUGIN}")
    print(f"Designer-Daten: {USERDATA}")
    print(f"Sicherungen: {BACKUPS}")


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


def apply_block(text, block, installing, anchor=None):

    count = text.count(block)

    if count > 1:
        raise RuntimeError(
            "Designer-Patch mehrfach vorhanden."
        )

    if count == 1:
        return text if installing else text.replace(block, "", 1)

    if (
        "BEGIN PHOTOBOOTH DESIGNER" in text
        or "END PHOTOBOOTH DESIGNER" in text
    ):
        raise RuntimeError(
            "Abweichender Designer-Patch vorhanden. "
            "Bitte bisherige Version zuerst deinstallieren."
        )

    if not installing:
        return text

    if anchor is None:
        return text + block

    if text.count(anchor) != 1:
        raise RuntimeError(
            "Designer-Patchposition unbekannt."
        )

    return text.replace(anchor, block + anchor, 1)


def prepare(paths, installing):

    changes = {}

    application = paths["application"].read_bytes().decode("utf-8")
    api = paths["api"].read_bytes().decode("utf-8")
    admin = paths["admin"].read_bytes().decode("utf-8")
    index = paths["index"].read_bytes().decode("utf-8")

    application_block = (
        (ROOT / "patches/application.txt").read_text().rstrip()
        + "\n\n"
    )

    api_block = (
        "\n\n"
        + (ROOT / "patches/api_admin.txt").read_text().strip()
        + "\n"
    )

    admin_block = (
        "\n\n"
        + (ROOT / "patches/admin_config.txt").read_text().strip()
        + "\n"
    )

    application = apply_block(
        application,
        application_block,
        installing,
        "    # serve the spa #"
    )

    api = apply_block(api, api_block, installing)
    label_original = 'e.replace(/_/g,` `).split(`.`).pop()'
    label_prefix = 'e===`photoboothdesigner.photoboothdesigner`?`Designer`:'
    label_patched = label_prefix + label_original

    if installing:
        if admin.count(label_patched) == 0:
            if admin.count(label_original) != 1:
                raise RuntimeError(
                    "Designer-Menueposition unbekannt."
                )

            admin = admin.replace(
                label_original, label_patched, 1
            )

        elif admin.count(label_patched) != 1:
            raise RuntimeError(
                "Designer-Menuepatch mehrfach vorhanden."
            )

    else:
        if admin.count(label_prefix) > 1:
            raise RuntimeError(
                "Designer-Menuepatch mehrfach vorhanden."
            )

        admin = admin.replace(label_prefix, "", 1)

    admin = apply_block(admin, admin_block, installing)

    route_count = index.count(ROUTE)

    if route_count > 1:
        raise RuntimeError(
            "Designer-Route mehrfach vorhanden."
        )

    if installing and route_count == 0:

        if "AdminPhotoboothDesignerPage.js" in index:
            raise RuntimeError(
                "Unbekannte Designer-Routendefinition."
            )

        if index.count(ROUTE_ANCHOR) != 1:
            raise RuntimeError(
                "Frontend-Patchposition unbekannt."
            )

        index = index.replace(
            ROUTE_ANCHOR,
            ROUTE + ROUTE_ANCHOR,
            1
        )

    elif not installing and route_count == 1:
        index = index.replace(ROUTE, "", 1)

    elif not installing and "AdminPhotoboothDesignerPage.js" in index:
        raise RuntimeError(
            "Unbekannte Designer-Routendefinition."
        )

    if installing:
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


def detect_port():

    result = run(
        "systemctl", "--user", "show",
        SERVICE, "-p", "ExecStart", "--value",
        capture_output=True,
        text=True
    )

    match = re.search(
        r"--port(?:=|\s+)(\d+)",
        result.stdout
    )

    return int(match.group(1)) if match else 8000


def check_service(installing=None):

    port = detect_port()

    base = f"http://127.0.0.1:{port}"

    if installing is None:
        url = base + "/"
        expected = {200}
    else:
        url = base + "/api/admin/photobooth-designer/status"
        expected = {401} if installing else {404, 405}

    print("Dienst/API-Pruefung:", url)

    code = 0

    for attempt in range(45):

        active = subprocess.run(
            ["systemctl", "--user",
             "is-active", "--quiet", SERVICE]
        ).returncode == 0

        if active:
            try:
                with urllib.request.urlopen(url, timeout=2) as response:
                    code = response.status
            except urllib.error.HTTPError as error:
                code = error.code
            except OSError:
                code = 0

            if code in expected:
                print(f"OK - Dienst aktiv, HTTP {code}")
                return

        time.sleep(1)

    raise RuntimeError(
        f"Dienst/API-Pruefung fehlgeschlagen: HTTP {code}"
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
                path.write_bytes(content.encode("utf-8"))

        if not installing and PLUGIN.exists():
            shutil.rmtree(PLUGIN)

        service("start")
        check_service(installing)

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

    parser.add_argument(
        "--service",
        default="photobooth-app.service",
        help="Photobooth-Systemd-Benutzerdienst"
    )

    args = parser.parse_args()

    configure_environment(args.service)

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
