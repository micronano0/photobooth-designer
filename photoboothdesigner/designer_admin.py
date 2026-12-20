from fastapi import APIRouter, Depends, HTTPException


def require_plugin_enabled():
    from photobooth.container import container

    settings = container.config_service.get_current(
        "photoboothdesigner.photoboothdesigner", True
    )

    if not settings.get("common", {}).get("plugin_enabled", False):
        raise HTTPException(
            status_code=403,
            detail="Photobooth Designer ist deaktiviert."
        )


router = APIRouter(
    prefix="/photobooth-designer",
    tags=["admin", "photobooth-designer"],
    dependencies=[Depends(require_plugin_enabled)]
)


@router.get("/status")
def designer_status():
    return {
        "name": "Photobooth Designer",
        "version": "0.12.3",
        "integration": "native",
        "status": "ready"
    }


# Projektverwaltung

from datetime import datetime
from .project_storage import (
    PROJECTS,
    LOCK,
    project_path,
    read_json,
    read_recent,
    validate_project,
)


@router.get("/projects")
def list_projects():
    with LOCK:
        projects = []

        for path in PROJECTS.glob("*.json"):
            if path.name == "recent.json":
                continue

            if path.is_symlink() or not path.is_file():
                continue

            info = path.stat()

            projects.append({
                "name": path.name,
                "size": info.st_size,
                "modified": info.st_mtime
            })

        projects.sort(
            key=lambda item: item["modified"],
            reverse=True
        )

        return projects


@router.get("/recent")
def list_recent_projects():
    with LOCK:
        return [
            item for item in read_recent()
            if project_path(item["name"]).is_file()
        ]


@router.get("/project/{name}")
def open_project(name: str):
    with LOCK:
        try:
            path = project_path(name)

            if not path.is_file():
                raise HTTPException(
                    status_code=404,
                    detail="Projekt nicht gefunden."
                )

            data = read_json(path)
            validate_project(data)

            return data

        except ValueError as error:
            raise HTTPException(
                status_code=400,
                detail=str(error)
            ) from error


# BEGIN DESIGNER POST API

import json
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from .project_storage import (
    RECENT,
    MAX_SIZE,
    atomic_json,
    mark_recent,
    timestamp,
    font_catalog,
    public_catalog,
    import_font,
    remove_custom_fonts,
    find_font_usage,
)


def designer_json_response(data, code=200):
    return JSONResponse(content=data, status_code=code)


def execute_designer_post(route, data):
    try:
        with LOCK:
            if route == "/fonts/usage":

                ids = data.get("ids")

                if (
                    not isinstance(ids, list)
                    or not ids
                    or not all(isinstance(item, str) for item in ids)
                ):
                    raise ValueError("Ungueltige Schriftauswahl.")

                selected = [
                    font for font in font_catalog()
                    if font["id"] in ids
                ]

                if {font["id"] for font in selected} != set(ids):
                    raise ValueError("Schriftart nicht gefunden.")

                families = sorted({
                    font["family"] for font in selected
                })

                return designer_json_response({
                    "families": families,
                    "projects": find_font_usage(
                        families, PROJECTS
                    )
                })

            if route == "/fonts/delete":

                try:
                    result = remove_custom_fonts(
                        data["ids"],
                        PROJECTS
                    )
                finally:
                    font_catalog.cache_clear()

                return designer_json_response({
                    "ok": True,
                    "deleted": result,
                    "fonts": public_catalog(font_catalog())
                })

            if route == "/fonts/import":

                result = import_font(
                    data["filename"],
                    data["content"]
                )

                font_catalog.cache_clear()

                return designer_json_response({
                    "ok": True,
                    "imported": result,
                    "fonts": public_catalog(font_catalog())
                })

            if route == "/project/save":

                path = project_path(data["name"])
                design = data["design"]

                validate_project(design)

                if (
                    data.get("overwrite") is True
                    and not path.is_file()
                ):
                    return designer_json_response({
                        "error": "Projektdatei fehlt. Bitte Projekt speichern unter verwenden."
                    }, 404)

                if (
                    path.exists()
                    and data.get("overwrite") is not True
                ):
                    return designer_json_response({
                        "error": "Projekt existiert bereits."
                    }, 409)

                atomic_json(path, design)

                return designer_json_response({
                    "ok": True,
                    "name": path.name,
                    "saved": timestamp()
                })

            if route == "/project/rename":

                old_path = project_path(data["name"])
                new_path = project_path(data["new_name"])

                if not old_path.is_file():
                    return designer_json_response({
                        "error": "Projekt nicht gefunden."
                    }, 404)

                if old_path == new_path:
                    return designer_json_response({
                        "ok": True,
                        "name": old_path.name
                    })

                if new_path.exists():
                    return designer_json_response({
                        "error": "Projektname existiert bereits."
                    }, 409)

                design = read_json(old_path)
                validate_project(design)
                design["name"] = new_path.stem

                recent = read_recent()

                for item in recent:
                    if item["name"] == old_path.name:
                        item["name"] = new_path.name

                atomic_json(new_path, design)

                try:
                    old_path.unlink()
                except Exception:
                    new_path.unlink()
                    raise

                atomic_json(RECENT, recent)

                return designer_json_response({
                    "ok": True,
                    "name": new_path.name
                })

            if route == "/project/delete":

                path = project_path(data["name"])

                if not path.is_file():
                    return designer_json_response({
                        "error": "Projekt nicht gefunden."
                    }, 404)

                recent = [
                    item for item in read_recent()
                    if item["name"] != path.name
                ]

                path.unlink()
                atomic_json(RECENT, recent)

                return designer_json_response({
                    "ok": True,
                    "name": path.name
                })

            if route == "/recent/opened":

                path = project_path(data["name"])

                if not path.is_file():
                    raise ValueError("Projekt nicht gefunden.")

                mark_recent(path.name)

                return designer_json_response({
                    "ok": True
                })

            if route == "/recent/clear":

                atomic_json(RECENT, [])

                return designer_json_response({
                    "ok": True
                })

            designer_json_response({
                "error": "Unbekannte API."
            }, 404)

    except (ValueError, KeyError, TypeError) as error:
        return designer_json_response({
            "error": str(error)
        }, 400)

    except Exception:
        import logging
        logging.getLogger(__name__).exception(
            "Designer API error"
        )
        return designer_json_response({
            "error": "Interner Designer-Serverfehler."
        }, 500)


@router.post("/project/save")
@router.post("/project/rename")
@router.post("/project/delete")
@router.post("/recent/opened")
@router.post("/recent/clear")
@router.post("/fonts/usage")
@router.post("/fonts/import")
@router.post("/fonts/delete")
async def designer_post(request: Request):

    if request.headers.get(
        "content-type", ""
    ).split(";")[0].strip().lower() != "application/json":
        return designer_json_response({
            "error": "JSON-Daten erforderlich."
        }, 415)

    body = bytearray()

    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_SIZE:
            return designer_json_response({
                "error": "Anfrage zu gross."
            }, 413)

        body.extend(chunk)

    try:
        data = json.loads(body)

        if not isinstance(data, dict):
            raise ValueError("Ungueltige JSON-Daten.")

    except (ValueError, UnicodeError):
        return designer_json_response({
            "error": "Ungueltige JSON-Daten."
        }, 400)

    route = request.url.path.removeprefix(
        "/api/admin/photobooth-designer"
    )

    return await run_in_threadpool(
        execute_designer_post,
        route,
        data
    )

# END DESIGNER POST API


# BEGIN DESIGNER FONT API

from pathlib import Path
from fastapi.responses import FileResponse


@router.get("/fonts")
def list_fonts():
    with LOCK:
        return public_catalog(font_catalog())


@router.get("/fonts/{font_id}")
def get_font(font_id: str):

    with LOCK:
        font = next(
            (
                item for item in font_catalog()
                if item["id"] == font_id
            ),
            None
        )

        if font is None:
            raise HTTPException(
                status_code=404,
                detail="Schriftart nicht gefunden."
            )

        path = Path(font["path"])

        media_types = {
            ".ttf": "font/ttf",
            ".otf": "font/otf",
            ".woff": "font/woff",
            ".woff2": "font/woff2"
        }

        media_type = media_types.get(path.suffix.lower())

        if not path.is_file() or media_type is None:
            raise HTTPException(
                status_code=404,
                detail="Schriftdatei nicht gefunden."
            )

        return FileResponse(
            path,
            media_type=media_type,
            headers={
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff"
            }
        )

# END DESIGNER FONT API


@router.get("/actions")
def list_transfer_actions():
    """Return existing native image and collage actions."""

    from photobooth.container import container

    config = container.config_service.get_current(
        "app", True
    )

    actions = config.get("actions", {})

    result = {
        "image": [],
        "collage": []
    }

    for kind in ("image", "collage"):

        for index, action in enumerate(actions.get(kind, [])):

            result[kind].append({
                "kind": kind,
                "index": index,
                "name": action["name"]
            })

    return JSONResponse(
        content=result,
        headers={"Cache-Control": "no-store"}
    )


@router.post("/transfer")
async def api_transfer_template(request: Request):

    from .template_transfer import transfer_template
    from fastapi.concurrency import run_in_threadpool
    import json

    if request.headers.get(
        "content-type", ""
    ).split(";")[0].strip().lower() != "application/json":
        raise HTTPException(
            status_code=415,
            detail="JSON-Daten erforderlich."
        )

    body = bytearray()

    async for chunk in request.stream():
        if len(body) + len(chunk) > 100 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="Vorlage ist zu gross."
            )
        body.extend(chunk)

    try:
        data = json.loads(body)

        if not isinstance(data, dict):
            raise ValueError("Ungueltige Transferdaten.")

        return await run_in_threadpool(transfer_template, data)

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc)
        ) from exc

    except Exception as exc:
        import logging

        logging.getLogger(__name__).exception(
            "Designer-Transfer fehlgeschlagen."
        )

        raise HTTPException(
            status_code=500,
            detail="Transfer fehlgeschlagen. Bitte Photobooth-Log pruefen."
        ) from exc
