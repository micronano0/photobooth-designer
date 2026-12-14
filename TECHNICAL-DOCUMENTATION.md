# Photobooth Designer — Technical Documentation

**Release:** 0.12.2 · **Target:** Photobooth App 9.0.0 · **Date:** 14 December 2026  
**Repository:** [micronano0/photobooth-designer](https://github.com/micronano0/photobooth-designer)  
**Licence:** MIT (third-party components retain their respective licences)

## 1. Purpose and scope

Photobooth Designer is an integrated graphical editor for photo booth overlays and collages. It provides a browser-based canvas for arranging photo placeholders, graphics, text and backgrounds. Designs can be saved as editable projects, exported as PNG/JSON or ZIP packages, or transferred directly into native Photobooth actions.

It is not a replacement for the Photobooth capture pipeline, nor an editor for the entire Photobooth user interface. The independent Overlay Analyzer plugin is not a dependency and must remain unaffected by installation or removal.

## 2. Compatibility and dependencies

| Component | Release or requirement |
| --- | --- |
| Photobooth App | 9.0.0; specific bundled frontend assets |
| Host | Debian 13; x86-64 and Raspberry Pi 4 ARM64 with user-level pipx |
| Python | 3.11.2 (x86-64), 3.13.5 (ARM64) |
| Browser | Modern browser with Canvas, IndexedDB and Web Workers |
| Fabric.js | 7.4.0 |
| JSZip | 3.10.1 |
| Clipper | 6.4.2.2 JavaScript port |
| Node.js | 20.15.1 used for development checks; not required for ordinary browser use |

The installer is version-specific. Other Photobooth releases, installation layouts, operating systems and frontend builds have not been qualified. A matching version string alone does not establish compatibility with modified frontend bundles.

## 3. Architecture

```mermaid
flowchart TD
    A[Photobooth administration] --> B[Designer iframe]
    B --> C[Fabric.js canvas and editor modules]
    C --> D[Geometry and mask workers]
    C --> E[IndexedDB autosave]
    C --> F[Authenticated admin API]
    F --> G[Project and font storage]
    F --> H[Native template transfer]
    H --> I[Photobooth configuration and overlay files]
    C --> J[PNG / JSON / ZIP export]
```

The editor runs in the browser. Geometry editing, rendering, layer operations, history and export are primarily client-side. Python modules provide persistent storage, font management and native Photobooth integration. No separate production web server is required.

The native admin page embeds the editor at `/photobooth-designer/`. The admin route is `/#/admin/photobooth-designer`. The standard Photobooth service serves both the editor and API.

## 4. Release structure

The following is a logical overview, not an exhaustive file manifest.

```text
photobooth-designer-0.12.2/
  install.sh
  uninstall.sh
  manage.py
  LICENSE
  THIRD-PARTY-NOTICES.md
  patches/
    admin_config.txt
    api_admin.txt
    application.txt
  photoboothdesigner/
    __init__.py
    config.py
    photoboothdesigner.py
    designer_admin.py
    project_storage.py
    font_manager.py
    template_transfer.py
    frontend/
      AdminPhotoboothDesignerPage.js
    editor/
      index.html
      designer.css
      interface.css
      freeform.css
      designer.js
      storage.js
      autosave-db.js
      history.js
      startup.js
      ...
      vendor/
```

The release must not include private projects, imported fonts, user photos, configuration backups, development backups, logs or credentials.

## 5. Installation and removal

Extract the release and execute the following as the account running Photobooth:

```bash
python3 manage.py check
./install.sh
systemctl --user is-active photobooth-app.service
```

`check` validates the Photobooth version and patch locations and prepares installation/removal plans without modifying system files. Installation backs up affected files, stops the user service, installs the plugin and applies its integration patches, then restarts the service. The installer checks service activity and attempts rollback if installation fails.

Removal:

```bash
./uninstall.sh
```

Removal strips Designer-specific integration patches and removes the installed plugin and admin page. Persistent projects and fonts remain. Back up user data before maintenance. Native actions and transferred overlays are separate from editable projects.

The installer reads `ExecStart` from the Photobooth systemd user service and detects the Python interpreter directly or from the launcher shebang. It preserves the interpreter path rather than resolving its virtual-environment symlink and queries `sysconfig` for site-packages. Both `~/.local/pipx/venvs/photobooth-app/` and `~/.local/share/pipx/venvs/photobooth-app/` were tested. The required authentication asset is also checked. It uses backups under `~/photobooth-designer-backups/`. Other launcher formats and environments have not been qualified. Rollback fault injection and concurrent installer execution have not been qualified.

## 6. Native Photobooth integration

The Python plugin exposes its configuration through the Photobooth plugin system. Its enable flag controls availability of Designer operations. The native integration adds:

- A static mount for the editor before the SPA fallback.
- An admin API router protected by the existing active-user authentication dependency.
- An admin page containing the editor iframe.
- A launch button in the plugin configuration page.
- A route in the bundled admin frontend.

Integration patches are marked with `BEGIN PHOTOBOOTH DESIGNER` and `END PHOTOBOOTH DESIGNER` where applicable. The route and page asset are also managed by the installer. Preserve unrelated modifications and other plugins.

The release targets the following Photobooth 9.0.0 frontend assets:

- `AdminConfigPage-C6cZa9kQ.js`
- `index-o8tcM5MT.js`
- `runtime-core.esm-bundler-DTnvIjeT.js`
- `auth-CyfwoILm.js`

These are build-specific identifiers, not a stable upstream extension API. Revalidate patch anchors, imports and minified symbols before supporting another build.

## 7. Frontend module responsibilities

| Area | Representative modules | Responsibility |
| --- | --- | --- |
| Canvas | `designer.js`, `background.js`, `dimensions.js` | Canvas, object creation, dimensions and background |
| UI | `interface.js`, `statusbar.js`, `shortcuts.js`, `help.js` | Menus, commands, status and help |
| Layers | `layers.js`, `layer-order.js`, `layer-state.js`, `layer-thumbnails.js` | Ordering, visibility, locks and previews |
| Groups | `layer-groups.js`, `layer-group-actions.js`, `layer-group-transform.js`, `layer-group-selection.js` | Logical groups and transformations |
| Positioning | `alignment.js`, `rotation-controls.js`, `object-mirror.js`, `frame-modes.js` | Alignment, distribution, rotation and mirroring |
| Colour masks | `color-mask.js`, `color-selection.js`, `freeform-photo.js` | Colour-based transparency and raster photo shapes |
| Overlay analysis | `overlay-import.js`, `overlay-analysis.js`, `overlay-shapes.js`, `overlay-frames.js`, `overlay-guides.js` | Detect transparent regions and generate placeholders |
| Vector editing | `freeform-geometry.js`, `freeform-drawing.js`, `freeform-editing.js` | Drawing, Bézier geometry and contour editing |
| Contour tools | `freeform-simplification-client.js`, `freeform-offset-client.js`, `freeform-offset-transform.js`, `freeform-offset-tools.js` | Simplification and offset calculations |
| Soft edges | `freeform-softedge-client.js`, `freeform-softedge-mask.js`, `freeform-softedge-transform.js`, `freeform-softedge-controller.js` | Alpha masks and transformation handling |
| Merge | `photo-union.js` | Combine eligible photo layers into a raster freeform |
| Persistence | `storage.js`, `autosave-db.js`, `project-changes.js`, `project-manager.js`, `history.js` | Validation, autosave, server projects and undo/redo |
| Fonts | `fonts.js`, `font-picker.js`, `font-manager.js` | Font selection and management |
| Export | `export.js`, `collage-export.js`, `package-export.js`, `package-import.js` | PNG, collage JSON and project packages |
| Integration | `integration-api.js`, `template-transfer.js`, `startup.js` | Authentication, native transfer and initialization |

Scripts share editor state and depend on the loading order in `index.html`. The table is grouped by responsibility, not script execution order. In particular, load `autosave-db.js` before `storage.js`, and initialize storage before history. Update script/style cache query parameters when changing frontend files.

## 8. Canvas and project model

The project format identifier is `photobooth-designer`, version 1. Projects contain canvas dimensions, background, serialized Fabric objects and Designer-specific metadata. Images are embedded as data URIs. The editor supports rectangles, ellipses, editable text and image objects; raster masks represent freeform photo placeholders.

Validation limits include dimensions of 100–8000 pixels per axis and up to 500 objects. Ordinary image imports are limited to 30 MB. Arbitrary Fabric clip paths, filters and shadows are not part of the supported project format. Server project size limit: 100 MiB. Font import limit: 20 MB.

Designer metadata distinguishes photo placeholders from ordinary graphics and text. Relevant properties include `designerType`, `designerShape`, `designerFreeformColor` and `designerGroupId`. IDs support stable object identification. Group membership is logical metadata rather than a general nested Fabric group hierarchy. Preserve metadata when cloning, serializing, restoring or replacing objects.

Coordinates are expressed in template pixels. Zoom is a display transform and must not alter exported geometry. Photo placeholder colours are editor-only; PNG export uses their alpha masks rather than their visible editor colours.

## 9. Layer and transformation semantics

Layer order determines visual stacking. Visibility and lock state constrain editing. Groups support collective movement, proportional scaling and rotation, while individual group members remain selectable. Group alignment can treat the group as a single unit or operate on selected members individually. Nested groups are not supported.

Distribution requires at least three alignment units and equalizes gaps between object edges. Mirroring uses an object's centre or the common centre of a selection. Mirroring a placeholder changes its shape, not the subsequently captured camera image.

Native collage export does not support arbitrary skew. Validate transforms before transfer. Group transformations constrain skew and scaling; ordinary multiple selections require particular care.

## 10. Overlay analysis and raster shapes

An imported PNG can establish the template dimensions and a background overlay. Alpha analysis detects transparent regions, filters small regions and generates photo frames. Options include alpha threshold, minimum region area, overlap and handling of transparent borders.

An existing scaled graphic can also be analysed if it is centred, fills the template and has no rotation, mirroring, skew or crop. The scaled analysis uses a temporary canvas at template resolution. Detected opening contours are mapped back to image-local coordinates for display; generated photo frames remain in template coordinates. The original-size path remains available.

Colour selection provides a separate workflow: selected colours can be made transparent, converted into separate photo placeholders, or combined into one placeholder. Raster freeforms without vector geometry cannot be edited as Bézier contours. Opening contours and selected photo-frame outlines are editor guides and are not exported.

## 11. Vector geometry and contour editing

Vector freeforms use anchor points and optional Bézier handles. Geometry version 1 represents simple points; version 2 adds point modes and supports protected points. The documented limits are 4096 points, coordinate magnitude 16000 and handle magnitude 32000. Mask generation is limited to 8000 pixels per axis and 64 million pixels.

Supported point modes include automatic, corner, smooth and symmetric. Segment subdivision uses de Casteljau's algorithm. Curve smoothing changes the path between anchors without moving them; contour smoothing moves anchors and can preserve protected points and approximate polygon area. Simplification reduces point count but does not provide a complete topology guarantee.

Contour offset uses Clipper with integer scaling and flattened Bézier curves. The algorithm rejects invalid, collapsed, disconnected or holed offset results rather than silently accepting unsupported geometry. Offset can reset previous manual handles and point protection.

Since 0.12.1, basic rectangles, circles and ellipses can be opened in the contour editor. Applying converts them to vector freeforms, including when no anchor has moved. Cancelling leaves the original unchanged. Ellipses are represented using cubic Bézier approximations. Rounded rectangles are not supported by this basic-shape conversion. Object colour, name, group membership and layer position are preserved during conversion. Older freeforms without explicit colour metadata use the default purple.

## 12. Soft-edge masks and photo union

Soft edges are represented by partial alpha values. Supported vector shapes retain their configured softness in template pixels when scaled by regenerating the mask. Translation, rotation, mirroring and viewport zoom do not redefine the requested softness. Raster masks scale with their existing alpha edges.

Mask computation and geometry tools use worker modules where applicable. The main thread still performs canvas operations and image encoding. Busy flags prevent history and autosave from recording intermediate states. Prepare replacements before committing and restore previous state on failure.

`photo-union.js` merges at least two visible, unlocked, ungrouped photo layers that are contiguous in layer order. It renders their masks onto a template-sized canvas, combines alpha, crops to the occupied bounds and creates a single raster freeform. Disconnected openings in the result show the same camera photo. The operation is undoable, but individual source contours are no longer independently editable after the merge. The merged raster mask scales with its soft edges.

## 13. Persistence and autosave

Persistent data is separate from the installed plugin:

| Location | Purpose |
| --- | --- |
| `~/photobooth-data/plugins/photoboothdesigner/` | Installed code |
| `~/photobooth-data/photobooth-designer/projects/` | Editable server projects and recent-project metadata |
| `~/photobooth-data/photobooth-designer/fonts/` | Imported fonts |
| `~/photobooth-data/userdata/photobooth-designer/image/` | Transferred single-image overlays |
| `~/photobooth-data/userdata/photobooth-designer/collage/` | Transferred collage overlays |
| `~/photobooth-data/config/config.json` | Native Photobooth configuration |

Project and font data survive uninstall. Native action configuration and transferred PNGs must be backed up separately from editable projects. Private project directories are intended to use restrictive permissions.

### IndexedDB autosave (0.12.2)

The previous localStorage implementation could exceed browser quota with embedded image data. Release 0.12.2 uses IndexedDB:

- Database: `photobooth-designer`, version 1.
- Object store: `autosave`; record key: `current`.
- Legacy localStorage key: `photobooth-designer-autosave-v1`.
- On startup, restore IndexedDB first. If absent, migrate a valid legacy snapshot and remove the old key only after a successful write.
- Startup awaits storage restoration before initializing undo history.
- Autosave uses an approximately 800 ms debounce, a serialized promise queue and revision checks to avoid committing superseded queued snapshots unnecessarily.
- IndexedDB writes report completion after the transaction completes.

Autosave is browser-profile and origin specific. It is not a server backup. Immediate reload or browser termination before a pending write completes may lose recent edits. The displayed save status may lag during the debounce interval. Clean project status does not expose every pending or failed local write. Multi-tab conflict resolution is not implemented. Wait for successful autosave and explicitly save important projects on the server.

## 14. Undo and redo

`history.js` stores serialized project snapshots with a maximum of 50 undo steps and an estimated 64 MiB history budget. Identical embedded image data is deduplicated using image-reference maps. Unreferenced image entries are cleaned up when snapshots are discarded. New edits invalidate the redo branch. Restoration is asynchronous and should be treated as a single transaction from the user's perspective.

The memory budget is an estimate based on string lengths, not a hard browser memory cap. A single large snapshot can exceed the nominal budget. Newly rasterized masks may have distinct PNG data even for small geometry changes, reducing the effectiveness of deduplication.

Further memory optimization is deferred: investigate compact binary storage, exact-content deduplication and deterministic mask reconstruction without losing original graphics or changing project compatibility. Do not simply increase the memory limit as a substitute for this work.

## 15. Export and native transfer

PNG export renders a separate static canvas at template resolution. Photo placeholders are composited with `destination-out`, producing transparent openings and preserving partial alpha at soft edges. Editor guides are excluded. The exported PNG is independent of viewport zoom.

Collage definitions describe visible photo areas using rectangular positions, dimensions and rotation. Rotation is converted to the native convention. Unsupported transforms and negative positions are rejected where required by the export implementation.

The editor can export PNG and collage JSON separately or package them with the editable project in a ZIP file. Native transfer uses the existing authenticated admin API and offers creation of a new action or update of an existing action. Updating retains the action name, countdown and triggers; previous PNG files are not automatically deleted. Native texts and backgrounds are not automatically disabled. An optional LiveView setting replaces the general LiveView frame.

Single-image compatibility is checked automatically: one visible photo area, no rotation and matching alpha bounds. Other supported layouts use collage transfer. A collage may contain just one photo area.

**Native limitation:** Photobooth 9.0.0 composites rectangular photo regions before applying the shared PNG overlay. Overlapping rectangular bounds can cause one photo to appear in another opening, even if the actual freeform shapes do not overlap. Individual per-photo alpha masks are not implemented. Avoid overlapping bounds and verify with a real test capture.

## 16. API and security boundaries

The Designer admin API is mounted under `/api/admin/photobooth-designer/`. The following integration routes are documented from the development record:

| Route relative to prefix | Purpose |
| --- | --- |
| `/status` | Plugin status |
| `/actions` | Native action discovery |
| `/transfer` | Native template transfer (POST) |

Project and font operations are implemented in the admin router and associated storage modules. Consult `designer_admin.py` for the authoritative route list, methods, schemas and error responses; this document is not a complete API specification.

`integration-api.js` uses the existing Photobooth bearer token, restricts requests to the Designer admin API path and uses same-origin requests. Static editor assets are not themselves an authentication boundary. Browser-local autosave can remain accessible within the same browser profile after logout. Do not treat it as encrypted or account-isolated storage. Avoid exposing the administration service directly to untrusted networks.

## 17. Verification and maintenance

The development record includes successful user-confirmed tests for installation/removal, preservation of private project and font files, coexistence with Overlay Analyzer, layer operations, photo union, PNG preview, project persistence, native single-image and collage transfer, scaled overlay analysis, primitive contour conversion, colour preservation, soft-edge editing and IndexedDB migration/restoration of a large project. The final GitHub help links were also tested. On Raspberry Pi 4 ARM64, all eleven practical acceptance checks were confirmed, including coexistence with Overlay Analyzer, project persistence, autosave, PNG preview and native transfers. Installation, removal and reinstallation completed with the service active. Post-reinstallation project retention was reported by the installer but has not yet been independently confirmed by the user.

The final release check passed version, Python and frontend patch-position checks and installation/removal planning. JavaScript syntax checks passed during development. The final archive passed gzip/tar readability and SHA-256 verification. These are development and practical acceptance results, not an independent security audit or exhaustive automated test suite.

Recommended checks for future changes:

```bash
# Run from the extracted release directory
python3 manage.py check
find photoboothdesigner/editor -maxdepth 1 -name '*.js' -exec node --check {} \;
```

After installation, check service status, open the Designer through the authenticated administration page and refresh cached frontend assets. Test only affected workflows during development, then run a consolidated regression before a release. Include save/reload, undo/redo, export, native transfer, uninstall and coexistence with unrelated plugins when those boundaries change.

## 18. Troubleshooting and backups

```bash
systemctl --user status photobooth-app.service
journalctl --user -u photobooth-app.service -n 100 --no-pager
```

Check the browser console for frontend, worker or IndexedDB errors. For failed transfers, inspect the PNG preview, action type and Photobooth logs. Use Ctrl+F5 after frontend updates. A static HTTP development server alone cannot reproduce authenticated native integration.

Back up editable projects and fonts, native overlays and the Photobooth configuration. Keep a known-good release archive and its checksum. Verify archive integrity before relying on it. Do not include private data in public release packages.

## 19. Known limitations and deferred development

- Version-specific native integration; no general cross-version compatibility guarantee.
- Individual native photo alpha masks are not implemented.
- Raster freeforms and merged masks cannot be edited as independent vector contours.
- Further history memory optimization and lower-resolution interactive mask previews are deferred.
- Full topology preservation during contour simplification is not guaranteed.
- Extreme canvas sizes, storage failures, multi-tab autosave conflicts and installer rollback failure scenarios have not been exhaustively tested.
- A future UI/screen designer, non-destructive graphic masks and advanced text effects are potential extensions, not features of 0.12.2.

## 20. Licensing and documentation basis

The project is released under the MIT licence, Copyright 2026 micronano0. See `LICENSE` and `THIRD-PARTY-NOTICES.md` for bundled component notices. The exact versions of all transitively embedded dependencies have not been fully verified; review the bundled notices before redistribution.

This document is based on the technical development handover dated 13 December 2026, subsequent source excerpts, confirmed implementation changes and practical tests through release 0.12.2, and the final German user manual. The complete final release source tree was not independently audited when preparing this document. The actual release files are authoritative for exact implementation details, API schemas and script ordering.
