# Changelog

## 0.12.3 – 2026-12-20

### Improvements

- Improved compatibility with the original Photobooth App 9.0.0.
- Dynamic detection of the Photobooth data directory.
- Improved storage handling for projects, custom fonts and transferred templates.
- Support for selecting an alternative systemd user service.
- Improved installation, uninstallation and rollback handling.
- Improved compatibility with other Photobooth plugins.
- Shortened administration menu entry: **Designer**.
- Updated integrated help and German and English documentation.

### Validation

- 23 automated tests passed.
- 10 individual practical tests passed.
- 12 combined practical tests passed.
- Byte-for-byte restoration of the original Photobooth files verified.
- Existing user projects and configuration retained.
- Final release archive installation verified.

### Plugin compatibility

Successfully tested together with:

- OverlayAnalyzer 1.0.1
- Live Collage Preview 1.0.1
- Capture Recovery 0.1.2

Recommended installation order: OverlayAnalyzer → Designer → Live Collage → Capture Recovery.

Uninstall in reverse order.

### Upgrade

Uninstall the previous version before installing v0.12.3.

Clear the browser cache and restart the browser after installation, updating or uninstallation.

This release has been tested on Debian x86-64 with Photobooth App 9.0.0. ARM64 retesting is pending.

---
All notable changes to Photobooth Designer are documented in this file.

Versions prior to 0.12.2 were internal development milestones. Version 0.12.2 is the first planned public release. The earlier entries below summarize development milestones rather than previously published GitHub releases.

## [0.12.2] — 2026-12-14

### Added
- IndexedDB-based local autosave for projects containing large embedded images.
- Automatic migration of the previous localStorage autosave snapshot after successful database storage.
- GitHub project links in the Help menu and About dialog.
- German and English user manuals and technical documentation.

### Changed
- Project restoration completes before undo/redo history is initialized.
- Autosave writes are queued and superseded queued snapshots are skipped.
- Save status provides feedback on pending and failed autosave writes for modified projects.

### Fixed
- Browser localStorage quota errors preventing large projects from being restored correctly after reloading the editor.

### Compatibility
- Targets Photobooth App 9.0.0 with the supported frontend build and user-level pipx installation.
- Automatically detects the Python interpreter from the systemd user service, supporting both tested pipx directory layouts.
- Installation, removal, reinstallation and practical Designer functions tested on Debian 13 x86-64 and Raspberry Pi 4 ARM64 (Python 3.11.2 and 3.13.5 respectively).
- Autosave remains browser-local; save important projects explicitly on the server.

## 0.12.1 — 2026-12-14 (internal)

### Added
- Contour editing for rectangular, circular and elliptical photo placeholders.
- Conversion of basic photo shapes to editable vector freeforms when applying contour edits.
- Soft-edge editing for supported basic photo shapes without requiring manual anchor-point changes.

### Fixed
- Original placeholder colours are preserved when converting basic photo shapes to vector freeforms.
- Colour metadata is retained during serialization, duplication and mask regeneration.

### Changed
- Updated the integrated help to describe the extended contour editing workflow.

## 0.12.0 — 2026-12-14 (internal)

### Added
- Integrated installer and uninstaller with compatibility checks, backups and rollback handling.
- Merging of eligible photo layers into a single raster freeform, including disconnected openings displaying the same photo.
- Overlay analysis for scaled, centred graphics that fill the entire template without rotation, mirroring or cropping.
- Expanded integrated help covering freeform tools, soft edges, photo merging and display guides.
- Project and third-party licence notices.

### Changed
- Photo-frame guides and labels are displayed for selected photo objects only.
- Release packaging excludes private projects, imported fonts and development backups.

### Verified
- Installation and removal preserve private projects and fonts.
- Coexistence with the independent Overlay Analyzer plugin.
- PNG preview, project persistence, undo/redo and native single-image and collage transfer.

## 0.11.0 — Internal integration milestone

### Added
- Native integration into the Photobooth administration interface.
- Authenticated admin API, plugin configuration and embedded Designer page.
- Persistent server-side project and font management.
- Direct creation and updating of native single-image and collage actions.
- Optional transfer of the template as the general LiveView frame.

### Developed during the integration cycle
- Point-by-point and freehand drawing of photo shapes.
- Bézier contour editing, anchor-point protection, smoothing, simplification and contour offset.
- Soft-edge masks and automatic mask regeneration for supported vector shape transformations.
- Logical layer groups, group transformations and advanced alignment tools.

## 0.10.2 and earlier — Internal standalone development

The standalone development cycle established the graphical editor and its core functionality:

- Configurable canvas dimensions, zoom and backgrounds.
- Photo placeholders, editable text and imported graphics.
- Layer ordering, selection, visibility, locking and object properties.
- Alignment, distribution, rotation, mirroring and duplication.
- Colour-based transparency and photo shape generation.
- Transparent PNG overlay analysis and collage definitions.
- Editable project files, undo/redo and embedded image deduplication.
- PNG preview and export, collage JSON and ZIP project packages.

## Known limitations and deferred improvements

- Native integration is specific to the supported Photobooth App 9.0.0 build.
- Overlapping rectangular photo bounds may cause unintended image overlap in native collages; individual photo alpha masks are not implemented.
- Raster freeforms do not support independent vector contour editing.
- Further history memory optimization and interactive mask preview optimization are deferred.
- IndexedDB autosave cannot guarantee preservation of edits if the browser closes before a pending write completes; multi-tab conflict resolution is not implemented.
- A general Photobooth screen designer, non-destructive graphic contour masks and advanced text effects are potential future extensions, not current features.

See [TECHNICAL-DOCUMENTATION.md](TECHNICAL-DOCUMENTATION.md) for implementation details and additional limitations.

[0.12.2]: https://github.com/micronano0/photobooth-designer/releases/tag/v0.12.2
