"""Native Photobooth template transfer."""

import base64
import binascii
import io
import math
import unicodedata

from PIL import Image

MAX_PNG_SIZE = 64 * 1024 * 1024
MAX_DIMENSION = 8000
MAX_PHOTOS = 500


def validate_transfer(data):
    if not isinstance(data, dict):
        raise ValueError("Ungueltige Transferdaten.")

    kind = data.get("kind")

    if kind not in ("image", "collage"):
        raise ValueError("Ungueltiger Aktionstyp.")

    mode = data.get("mode", "new")

    if mode not in ("new", "update"):
        raise ValueError("Ungueltiger Transfermodus.")

    target_index = None
    target_name = None

    if mode == "update":

        target_index = data.get("target_index")
        target_name = data.get("target_name")

        if type(target_index) is not int or target_index < 0:
            raise ValueError("Ungueltige Aktionsposition.")

        if not isinstance(target_name, str) or not target_name.strip():
            raise ValueError("Bestehende Aktion fehlt.")

    name = (
        target_name if mode == "update"
        else data.get("name")
    )

    if not isinstance(name, str):
        raise ValueError("Ungueltiger Aktionsname.")

    name = unicodedata.normalize("NFC", name.strip())

    if not name or len(name) > 120:
        raise ValueError("Aktionsname fehlt oder ist zu lang.")

    if any(ord(c) < 32 or ord(c) == 127 for c in name):
        raise ValueError("Ungueltige Zeichen im Aktionsnamen.")

    liveview = data.get("liveview", False)

    if type(liveview) is not bool:
        raise ValueError("Ungueltige LiveView-Einstellung.")

    content = data.get("png")

    if not isinstance(content, str):
        raise ValueError("PNG-Daten fehlen.")

    prefix = "data:image/png;base64,"

    if content.startswith(prefix):
        content = content[len(prefix):]

    if len(content) > ((MAX_PNG_SIZE + 2) // 3) * 4:
        raise ValueError("PNG-Datei ist zu gross.")

    try:
        raw = base64.b64decode(content, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError("Ungueltige PNG-Daten.") from exc

    if not raw or len(raw) > MAX_PNG_SIZE:
        raise ValueError("Ungueltige PNG-Dateigroesse.")

    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format != "PNG":
                raise ValueError("Nur PNG-Dateien erlaubt.")

            width, height = img.size

            if not (
                100 <= width <= MAX_DIMENSION
                and 100 <= height <= MAX_DIMENSION
            ):
                raise ValueError("Ungueltige Bildabmessungen.")

            if getattr(img, "n_frames", 1) != 1:
                raise ValueError("Animierte PNGs sind nicht erlaubt.")

            img.verify()

        with Image.open(io.BytesIO(raw)) as img:
            alpha = img.convert("RGBA").getchannel("A")
            transparent_bbox = alpha.point(
                lambda value: 255 if value < 255 else 0
            ).getbbox()

    except Exception as exc:
        raise ValueError(
            "PNG konnte nicht validiert werden: " + str(exc)
        ) from exc

    if transparent_bbox is None:
        raise ValueError("PNG enthaelt keine transparente Fotoflaeche.")

    collage = data.get("collage")

    if not isinstance(collage, dict):
        raise ValueError("Fotogeometrie fehlt.")

    if (
        collage.get("canvas_width") != width
        or collage.get("canvas_height") != height
    ):
        raise ValueError("PNG- und Canvas-Abmessungen stimmen nicht ueberein.")

    definitions = collage.get("merge_definition")

    if not isinstance(definitions, list):
        raise ValueError("Ungueltige Fotodefinition.")

    if not 1 <= len(definitions) <= MAX_PHOTOS:
        raise ValueError("Ungueltige Anzahl an Fotoflaechen.")

    clean_definitions = []

    for index, item in enumerate(definitions):
        if not isinstance(item, dict):
            raise ValueError("Ungueltige Fotoflaeche.")

        for key in ("pos_x", "pos_y", "width", "height", "rotate"):
            if type(item.get(key)) is not int:
                raise ValueError(f"Ungueltiger Wert: {key}")

        if item["pos_x"] < 0 or item["pos_y"] < 0:
            raise ValueError("Negative Fotoposition.")

        if not (
            1 <= item["width"] <= MAX_DIMENSION
            and 1 <= item["height"] <= MAX_DIMENSION
        ):
            raise ValueError("Ungueltige Fotogroesse.")

        if not -180 <= item["rotate"] <= 180:
            raise ValueError("Ungueltiger Rotationswinkel.")

        clean_definitions.append({
            "description": str(
                item.get("description", f"Bild{index + 1}")
            )[:200],
            "predefined_image": None,
            "image_filter": "original",
            "pos_x": item["pos_x"],
            "pos_y": item["pos_y"],
            "pos_z": index,
            "width": item["width"],
            "height": item["height"],
            "rotate": item["rotate"],
        })

    # Fotoflaechen innerhalb der Vorlage pruefen.
    tolerance = 2

    for item in clean_definitions:
        w = item["width"]
        h = item["height"]
        cx = item["pos_x"] + w / 2
        cy = item["pos_y"] + h / 2

        angle = math.radians(item["rotate"])

        half_w = (
            abs(w * math.cos(angle)) +
            abs(h * math.sin(angle))
        ) / 2

        half_h = (
            abs(w * math.sin(angle)) +
            abs(h * math.cos(angle))
        ) / 2

        if (
            cx - half_w < -tolerance
            or cy - half_h < -tolerance
            or cx + half_w > width + tolerance
            or cy + half_h > height + tolerance
        ):
            raise ValueError(
                item["description"] +
                ": Fotoflaeche liegt ausserhalb der Vorlage."
            )

    if kind == "image":
        if len(clean_definitions) != 1:
            raise ValueError(
                "Ein Einzelbild benoetigt genau eine Fotoflaeche."
            )

        if clean_definitions[0]["rotate"] != 0:
            raise ValueError(
                "Gedrehte Fotoflaechen bitte als Collage uebertragen."
            )

    if kind == "image":
        item = clean_definitions[0]

        expected_bbox = (
            item["pos_x"],
            item["pos_y"],
            item["pos_x"] + item["width"],
            item["pos_y"] + item["height"],
        )

        if any(
            abs(actual - expected) > tolerance
            for actual, expected in zip(
                transparent_bbox, expected_bbox
            )
        ):
            raise ValueError(
                "PNG-Transparenz stimmt nicht mit "
                "der Einzelbild-Fotoflaeche ueberein. "
                "Bitte Vorlage pruefen oder als Collage uebertragen."
            )

    return {
        "kind": kind,
        "name": name,
        "mode": mode,
        "target_index": target_index,
        "target_name": target_name,
        "png": raw,
        "liveview": liveview,
        "width": width,
        "height": height,
        "transparent_bbox": transparent_bbox,
        "merge_definition": clean_definitions,
    }


def build_action(transfer, overlay_path):
    """Create a native Photobooth action without persisting it."""

    from photobooth.services.config.groups.actions import (
        SingleImageConfigurationSet,
        CollageConfigurationSet,
    )

    kind = transfer["kind"]
    name = transfer["name"]

    if kind == "image":
        model = SingleImageConfigurationSet

        processing = {
            "img_frame": {
                "enable": True,
                "image": overlay_path,
                "mirror_effect": False,
            },
            "texts_enable": False,
        }

        icon = "photo_camera"

    elif kind == "collage":
        model = CollageConfigurationSet

        processing = {
            "canvas_width": transfer["width"],
            "canvas_height": transfer["height"],
            "merge_definition": transfer["merge_definition"],
            "canvas_fill_background_enable": False,
            "canvas_img_background_enable": False,
            "canvas_img_front_enable": True,
            "canvas_img_front_file": overlay_path,
            "canvas_texts_enable": False,
        }

        icon = "auto_awesome_mosaic"

    else:
        raise ValueError("Ungueltiger Aktionstyp.")

    action = model.model_validate({
        "name": name,
        "jobcontrol": {},
        "processing": processing,
        "trigger": {
            "ui_trigger": {
                "show_button": True,
                "title": name,
                "icon": icon,
                "use_custom_color": False,
            },
            "keyboard_trigger": {
                "keycode": "",
            },
            "gpio_trigger": {
                "pin": "",
            },
        },
    })

    return action.model_dump(mode="json")


def update_action(existing_action, transfer, overlay_path):
    """Update template-related settings of an existing action."""

    from copy import deepcopy

    action = deepcopy(existing_action)
    processing = action.get("processing")

    if not isinstance(processing, dict):
        raise ValueError("Aktionsverarbeitung fehlt.")

    kind = transfer["kind"]

    if kind == "image":

        frame = processing.get("img_frame")

        if not isinstance(frame, dict):
            raise ValueError("Einzelbild-Rahmenkonfiguration fehlt.")

        frame["enable"] = True
        frame["image"] = overlay_path

    elif kind == "collage":

        processing["canvas_width"] = transfer["width"]
        processing["canvas_height"] = transfer["height"]

        processing["merge_definition"] = deepcopy(
            transfer["merge_definition"]
        )

        processing["canvas_img_front_enable"] = True
        processing["canvas_img_front_file"] = overlay_path

    else:
        raise ValueError("Ungueltiger Aktionstyp.")

    return action


def prepare_configuration(current_config, transfer, overlay_path):
    """Create or update an action without modifying the current configuration."""

    from copy import deepcopy

    kind = transfer["kind"]
    name = transfer["name"]

    if kind not in ("image", "collage"):
        raise ValueError("Ungueltiger Aktionstyp.")

    config = deepcopy(current_config)

    actions = config.get("actions")

    if not isinstance(actions, dict):
        raise ValueError("Photobooth-Aktionskonfiguration fehlt.")

    entries = actions.get(kind)

    if not isinstance(entries, list):
        raise ValueError("Ungueltige Aktionsliste.")

    mode = transfer.get("mode", "new")

    if mode == "new":

        normalized_name = unicodedata.normalize(
            "NFC", name.strip()
        ).casefold()

        for entry in entries:

            existing_name = unicodedata.normalize(
                "NFC", entry.get("name", "").strip()
            ).casefold()

            if existing_name == normalized_name:
                raise ValueError(
                    "Eine Aktion mit diesem Namen existiert bereits."
                )

        action = build_action(transfer, overlay_path)

        entries.append(action)

        action_index = len(entries) - 1

    elif mode == "update":

        action_index = transfer.get("target_index")
        target_name = transfer.get("target_name")

        if (
            type(action_index) is not int
            or not 0 <= action_index < len(entries)
        ):
            raise ValueError(
                "Die ausgewaehlte Aktion existiert nicht mehr."
            )

        existing_action = entries[action_index]

        if existing_action.get("name") != target_name:
            raise ValueError(
                "Die Aktionsliste wurde geaendert. "
                "Bitte Aktion erneut auswaehlen."
            )

        entries[action_index] = update_action(
            existing_action,
            transfer,
            overlay_path
        )

    else:
        raise ValueError("Ungueltiger Transfermodus.")

    if transfer.get("liveview", False):

        ui = config.get("uisettings")

        if not isinstance(ui, dict):
            raise ValueError("UI-Konfiguration fehlt.")

        frame = ui.get("livestream_frameoverlay")

        if not isinstance(frame, dict):
            raise ValueError("LiveView-Konfiguration fehlt.")

        frame["enable"] = True
        frame["image"] = overlay_path

    return config, action_index


def store_overlay(transfer, data_root=None):
    """Store a validated overlay without overwriting existing files."""

    import os
    from pathlib import Path
    from uuid import uuid4

    kind = transfer["kind"]

    if kind not in ("image", "collage"):
        raise ValueError("Ungueltiger Aktionstyp.")

    root = (
        Path(data_root)
        if data_root is not None
        else Path.home() / "photobooth-data"
    ).resolve()

    relative_dir = (
        Path("userdata") / "photobooth-designer" / kind
    )

    directory = root / relative_dir

    if not directory.resolve().is_relative_to(root):
        raise ValueError("Ungueltiges Speicherverzeichnis.")

    directory.mkdir(parents=True, exist_ok=True)

    filename = f"designer-{uuid4().hex}.png"
    target = directory / filename

    created = False

    try:
        with target.open("xb") as file:
            created = True
            file.write(transfer["png"])
            file.flush()
            os.fsync(file.fileno())

    except Exception:
        if created:
            target.unlink(missing_ok=True)
        raise

    return (relative_dir / filename).as_posix()


def transfer_template(data):
    """Transfer a Designer template to the native Photobooth configuration."""

    from pathlib import Path
    from photobooth.container import container

    transfer = validate_transfer(data)

    current_config = container.config_service.get_current(
        "app", True
    )

    overlay_path = store_overlay(transfer)

    try:
        updated_config, action_index = prepare_configuration(
            current_config,
            transfer,
            overlay_path
        )

    except Exception:
        Path(overlay_path).unlink(missing_ok=True)
        raise

    container.config_service.validate_and_set_current_and_persist(
        "app",
        updated_config
    )

    container.reload()

    return {
        "ok": True,
        "kind": transfer["kind"],
        "mode": transfer["mode"],
        "name": updated_config["actions"][
            transfer["kind"]
        ][action_index]["name"],
        "index": action_index,
        "overlay": overlay_path,
        "liveview": transfer["liveview"]
    }
