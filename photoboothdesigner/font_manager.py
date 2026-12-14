"""Schriftartenverwaltung für Photobooth Designer."""

import hashlib
import base64
import tempfile
import os
import subprocess
import json

from pathlib import Path


ROOT = Path(__file__).resolve().parent
CUSTOM_FONTS = Path.home() / "photobooth-data" / "photobooth-designer" / "fonts"

SUPPORTED = {
    ".ttf", ".otf", ".woff", ".woff2"
}

FONT_FORMAT = (
    "%{family[0]}\t"
    "%{style[0]}\t"
    "%{weight}\t"
    "%{slant}\t"
    "%{file}\n"
)

WEIGHTS = {
    0: 100,
    40: 200,
    50: 300,
    55: 350,
    75: 380,
    80: 400,
    100: 500,
    180: 600,
    200: 700,
    205: 800,
    210: 900,
    215: 950
}


def css_weight(value):

    try:
        weight = float(value)
    except ValueError:
        return 400

    nearest = min(
        WEIGHTS,
        key=lambda item: abs(item - weight)
    )

    return WEIGHTS[nearest]


def read_fontconfig(command):

    result = subprocess.run(
        command,
        capture_output=True,
        text=True,
        check=True,
        timeout=30
    )

    return result.stdout.splitlines()


def scan_fonts():

    lines = read_fontconfig([
        "fc-list", "-f", FONT_FORMAT
    ])

    for path in sorted(CUSTOM_FONTS.rglob("*")):

        if path.is_symlink() or not path.is_file():
            continue

        if path.suffix.lower() not in SUPPORTED:
            continue

        try:
            lines.extend(read_fontconfig([
                "fc-scan", "--format",
                FONT_FORMAT, str(path)
            ]))
        except (subprocess.SubprocessError, OSError):
            continue

    fonts = {}

    for line in lines:

        parts = line.split("\t")

        if len(parts) != 5:
            continue

        family, style, weight, slant, filename = parts

        path = Path(filename)

        if not family or not path.is_file():
            continue

        if path.suffix.lower() not in SUPPORTED:
            continue

        path = path.resolve()

        custom = path.is_relative_to(
            CUSTOM_FONTS.resolve()
        )

        weight = css_weight(weight)

        font_style = (
            "italic" if slant == "100"
            else "oblique" if slant == "110"
            else "normal"
        )

        key = (
            family.casefold(),
            weight,
            font_style
        )

        priority = (
            int(custom),
            int("liberation2" in path.parts),
            int(path.suffix.lower() == ".ttf")
        )

        font_id = hashlib.sha256(
            str(path).encode("utf-8")
        ).hexdigest()[:24]

        entry = {
            "id": font_id,
            "family": family,
            "style": style,
            "weight": weight,
            "font_style": font_style,
            "format": path.suffix.lower()[1:],
            "source": "custom" if custom else "system",
            "path": str(path),
            "priority": priority
        }

        previous = fonts.get(key)

        if (
            previous is None
            or priority > previous["priority"]
            or (
                priority == previous["priority"]
                and str(path) < previous["path"]
            )
        ):
            fonts[key] = entry

    return sorted(
        fonts.values(),
        key=lambda item: (
            item["family"].casefold(),
            item["weight"],
            item["font_style"]
        )
    )


def public_catalog(fonts):

    return [
        {
            key: value
            for key, value in font.items()
            if key not in ("path", "priority")
        }
        for font in fonts
    ]



MAX_FONT_SIZE = 20 * 1024 * 1024

FONT_SIGNATURES = {
    ".ttf": (bytes.fromhex("00010000"), b"true", b"OTTO"),
    ".otf": (b"OTTO", bytes.fromhex("00010000")),
    ".woff": (b"wOFF",),
    ".woff2": (b"wOF2",)
}


def import_font(filename, encoded):

    if not isinstance(filename, str):
        raise ValueError("Ungueltiger Dateiname.")

    if not isinstance(encoded, str):
        raise ValueError("Ungueltige Schriftdaten.")

    suffix = Path(filename).suffix.lower()

    if suffix not in SUPPORTED:
        raise ValueError("Nicht unterstuetztes Schriftformat.")

    if len(encoded) > ((MAX_FONT_SIZE + 2) // 3) * 4:
        raise ValueError("Schriftdatei ist groesser als 20 MB.")

    try:
        data = base64.b64decode(encoded, validate=True)
    except Exception:
        raise ValueError("Ungueltige Base64-Daten.")

    if not 0 < len(data) <= MAX_FONT_SIZE:
        raise ValueError("Ungueltige Dateigroesse.")

    if data[:4] not in FONT_SIGNATURES[suffix]:
        raise ValueError("Datei ist keine gueltige Schriftdatei.")

    digest = hashlib.sha256(data).hexdigest()

    CUSTOM_FONTS.mkdir(mode=0o700, exist_ok=True)

    for font in scan_fonts():

        path = Path(font["path"])

        if path.stat().st_size != len(data):
            continue

        if hashlib.sha256(path.read_bytes()).hexdigest() == digest:
            raise ValueError(
                "Diese Schriftdatei ist bereits vorhanden: "
                + font["family"]
            )

    with tempfile.TemporaryDirectory(
        prefix="designer-font-"
    ) as directory:

        temporary = Path(directory) / ("import" + suffix)
        temporary.write_bytes(data)

        lines = read_fontconfig([
            "fc-scan",
            "--format",
            FONT_FORMAT,
            str(temporary)
        ])

        faces = []

        for line in lines:

            parts = line.split(chr(9))

            if len(parts) != 5:
                continue

            family, style, weight, slant, path = parts

            if not family.strip():
                continue

            font_style = (
                "italic" if slant == "100"
                else "oblique" if slant == "110"
                else "normal"
            )

            faces.append({
                "family": family,
                "style": style,
                "weight": css_weight(weight),
                "font_style": font_style
            })

        if not faces:
            raise ValueError(
                "Keine gueltige Schriftfamilie erkannt."
            )

        existing = {
            (
                font["family"].casefold(),
                font["weight"],
                font["font_style"]
            )
            for font in scan_fonts()
        }

        for face in faces:

            key = (
                face["family"].casefold(),
                face["weight"],
                face["font_style"]
            )

            if key in existing:
                raise ValueError(
                    "Schriftschnitt bereits vorhanden: "
                    + face["family"] + " " + face["style"]
                )

        target = CUSTOM_FONTS / (digest + suffix)

        # Bestehende Dateien niemals ueberschreiben.
        with target.open("xb") as file:
            try:
                file.write(data)
                file.flush()
                os.fsync(file.fileno())
            except Exception:
                target.unlink(missing_ok=True)
                raise

    return {
        "filename": filename,
        "size": len(data),
        "faces": faces
    }


if __name__ == "__main__":

    fonts = scan_fonts()

    families = sorted(
        {font["family"] for font in fonts},
        key=str.casefold
    )

    print("Schriftfamilien:", len(families))
    print("Schriftschnitte:", len(fonts))
    print()

    for family in families:

        variants = [
            font for font in fonts
            if font["family"] == family
        ]

        print(
            f"{family:<28}"
            f"{len(variants):>3} Schriftschnitte"
        )


def find_font_usage(families, projects_dir):

    wanted = {family.casefold() for family in families}

    def contains_font(value):

        if isinstance(value, dict):

            family = value.get("fontFamily")

            if isinstance(family, str):
                if family.casefold() in wanted:
                    return True

            return any(
                contains_font(item)
                for item in value.values()
            )

        if isinstance(value, list):
            return any(contains_font(item) for item in value)

        return False

    used = []

    for path in sorted(projects_dir.glob("*.json")):

        if path.name == "recent.json":
            continue

        if path.is_symlink() or not path.is_file():
            raise ValueError(
                "Projekt kann nicht sicher geprueft werden: "
                + path.name
            )

        try:
            design = json.loads(
                path.read_text(encoding="utf-8")
            )

            if (
                not isinstance(design, dict)
                or design.get("format") != "photobooth-designer"
                or not isinstance(design.get("canvas"), dict)
            ):
                raise ValueError("Unbekanntes Projektformat")

        except Exception as error:

            raise ValueError(
                "Projekt kann nicht geprueft werden: "
                + path.name + ": " + str(error)
            )

        if contains_font(design["canvas"]):
            used.append(path.name)

    return used


def remove_custom_fonts(ids, projects_dir):

    if (
        not isinstance(ids, list)
        or not ids
        or not all(isinstance(item, str) for item in ids)
    ):
        raise ValueError("Keine gueltige Schriftauswahl.")

    catalog = scan_fonts()

    selected = [
        font for font in catalog
        if font["id"] in ids
    ]

    if {font["id"] for font in selected} != set(ids):
        raise ValueError("Schriftart nicht gefunden.")

    if any(font["source"] != "custom" for font in selected):
        raise ValueError(
            "Systemschriftarten duerfen nicht geloescht werden."
        )

    paths = {Path(font["path"]) for font in selected}

    # Eine Datei kann mehrere Schriftschnitte enthalten.
    affected = [
        font for font in catalog
        if Path(font["path"]) in paths
    ]

    families = sorted({
        font["family"] for font in affected
    })

    used = find_font_usage(families, projects_dir)

    if used:
        raise ValueError(
            "Schriftart wird in folgenden Projekten verwendet:\n"
            + "\n".join(used)
        )

    root = CUSTOM_FONTS.resolve()

    for path in paths:

        if (
            path.is_symlink()
            or not path.is_file()
            or not path.resolve().is_relative_to(root)
            or path.suffix.lower() not in SUPPORTED
        ):
            raise ValueError(
                "Ungueltiger Schriftdateipfad."
            )

    for path in paths:
        path.unlink()

    return {
        "removed": len(paths),
        "families": families,
        "ids": sorted({
            font["id"] for font in affected
        })
    }
