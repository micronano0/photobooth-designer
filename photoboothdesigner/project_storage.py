#!/usr/bin/env python3

import json
import os
import re
import hmac
import base64
import getpass
import argparse
import tempfile
import threading
import unicodedata

from pathlib import Path
from datetime import datetime
from http.server import (
    SimpleHTTPRequestHandler,
    ThreadingHTTPServer
)
from urllib.parse import urlsplit, unquote

from .font_manager import scan_fonts, public_catalog, import_font, remove_custom_fonts, find_font_usage
from functools import lru_cache


@lru_cache(maxsize=1)
def font_catalog():
    return scan_fonts()



ROOT = Path.cwd().resolve() / "photobooth-designer"
SRC = ROOT / "src"
PROJECTS = ROOT / "projects"
RECENT = PROJECTS / "recent.json"

MAX_SIZE = 100 * 1024 * 1024
LOCK = threading.RLock()

PROJECTS.mkdir(mode=0o700, parents=True, exist_ok=True)


def timestamp():
    return datetime.now().astimezone().isoformat()


def project_path(name):

    name = unicodedata.normalize("NFC", name)

    if (
        not name
        or len(name.encode("utf-8")) > 240
        or name.startswith(".")
        or not name.lower().endswith(".json")
        or name.lower() == "recent.json"
        or re.search(r'[\\/:*?"<>|\x00-\x1f]', name)
    ):
        raise ValueError("Ungueltiger Projektname.")

    path = PROJECTS / name

    if path.is_symlink():
        raise ValueError("Symbolische Links sind nicht erlaubt.")

    return path


def atomic_json(path, data):

    fd, temporary = tempfile.mkstemp(
        prefix=".tmp-",
        dir=PROJECTS
    )

    try:
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(
                data, file,
                ensure_ascii=False,
                indent=2,
                allow_nan=False
            )
            file.flush()
            os.fsync(file.fileno())

        os.replace(temporary, path)

    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def read_json(path):

    with path.open(encoding="utf-8") as file:
        return json.load(file)


def read_recent():

    if not RECENT.exists():
        return []

    return read_json(RECENT)


def mark_recent(name):

    recent = [
        item for item in read_recent()
        if item["name"] != name
    ]

    recent.insert(0, {
        "name": name,
        "opened": timestamp()
    })

    atomic_json(RECENT, recent[:10])


def validate_project(data):

    if not isinstance(data, dict):
        raise ValueError("Ungueltige Projektdaten.")

    if (
        data.get("format") != "photobooth-designer"
        or data.get("version") != 1
    ):
        raise ValueError("Unbekanntes Projektformat.")

    for key in ("width", "height"):

        value = data.get(key)

        if type(value) is not int or not 100 <= value <= 8000:
            raise ValueError("Ungueltige Abmessungen.")

    canvas = data.get("canvas")

    if not isinstance(canvas, dict):
        raise ValueError("Canvas-Daten fehlen.")

    objects = canvas.get("objects")

    if not isinstance(objects, list) or len(objects) > 500:
        raise ValueError("Ungueltige Objektliste.")


