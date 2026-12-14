# Photobooth Designer

[Deutsch](README-DE.md) | English

**Version 0.12.2 — for Photobooth App 9.0.0**

Photobooth Designer is a graphical template and collage editor integrated directly into the Photobooth App administration. Create custom photo booth layouts, design transparent photo openings and transfer finished templates into native Photobooth actions — without a separate production web server.

## Screenshots

![Designer workspace with photo shapes and layers](docs/screenshots/designer.webp)

*Designer workspace with photo shapes and layers*

![Freeform contour editing](docs/screenshots/contour-editor.webp)

*Freeform contour editing*

![Transferred template in Photobooth LiveView](docs/screenshots/liveview.webp)

*Transferred template in Photobooth LiveView*

## Features

- Custom canvas dimensions, backgrounds, text, graphics and photo placeholders.
- Rectangular, circular, elliptical and freeform photo shapes.
- Layers, groups, alignment, distribution, rotation and mirroring.
- Colour picker with transparency and automatic photo shape creation.
- Automatic detection of transparent openings in existing PNG overlays.
- Freehand and point-by-point drawing, Bézier contour editing, smoothing, simplification and contour offset.
- Soft edges and merging of multiple photo shapes into a shared photo opening mask.
- Custom fonts, project management, undo/redo and IndexedDB autosave.
- PNG preview, PNG and collage JSON export, and ZIP project packages.
- Direct transfer to single-image and collage actions, including an optional LiveView frame.

## Requirements

- Photobooth App **9.0.0**, with the supported frontend build.
- Debian 13 with a user-level pipx installation: tested on x86-64 (Python 3.11.2) and Raspberry Pi 4 ARM64 (Python 3.13.5). The installer detects Python from the Photobooth systemd user service; both `~/.local/pipx/venvs/photobooth-app/` and `~/.local/share/pipx/venvs/photobooth-app/` were tested.
- A modern browser supporting Canvas, IndexedDB and Web Workers.

Other Photobooth versions and installation layouts have not been qualified. Back up your Photobooth configuration and user data before installation.

## Installation

Download the release archive from [Releases](https://github.com/micronano0/photobooth-designer/releases), extract it and open a terminal in the extracted directory. Run as the user running Photobooth:

```bash
python3 manage.py check
./install.sh
```

The installer backs up affected files, applies the integration patches and restarts the Photobooth service.

Open the Photobooth administration, enable the Photobooth Designer plugin and click **Designer starten** (Launch Designer). No additional server is required.

## Uninstallation

From the extracted release directory:

```bash
./uninstall.sh
```

Private projects and imported fonts are retained. Native Photobooth actions and transferred overlays are separate from editable Designer projects.

## Documentation

- [English user manual (PDF)](docs/User-Manual-EN.pdf)
- [German user manual (PDF)](docs/Benutzerhandbuch-DE.pdf)
- [Technical documentation](TECHNICAL-DOCUMENTATION.md)
- [Changelog](CHANGELOG.md)

## Known limitations

The native Photobooth collage pipeline uses rectangular photo regions beneath a shared PNG overlay. Overlapping rectangular bounds can cause photos to appear in unintended openings. Avoid overlapping bounds where possible and verify templates with a test capture.

Raster freeforms do not support independent Bézier contour editing. Autosave is browser-local and is not a substitute for saving projects on the server or maintaining backups. This release does not provide a general Photobooth screen or UI editor.

## Feedback and contributions

Use [GitHub Issues](https://github.com/micronano0/photobooth-designer/issues) to report reproducible problems or suggest improvements. Include the Designer and Photobooth versions, installation environment and steps to reproduce the issue. Remove credentials and private data from logs and screenshots.

## Licence

MIT — Copyright 2026 micronano0. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for bundled library notices.

Thanks to the Photobooth project and the developers of the open-source libraries used by this plugin.
