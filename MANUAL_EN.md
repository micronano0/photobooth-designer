# Photobooth Designer 0.12.3

## 1. Overview

Photobooth Designer is a graphical editor for creating
and editing photo templates and collages.

Photo frames, text and graphics can be positioned,
resized, rotated and organized in layers.

Completed templates can be transferred directly
into Photobooth.

## 2. Requirements

- Photobooth App 9.0.0.
- Linux with a systemd user service.
- Compatible Photobooth frontend bundles.
- A modern web browser.

## 3. Installation

Extract the ZIP archive and open a terminal in the
extracted directory.

Run as the Photobooth user, without sudo:

    bash install.sh

Clear the browser cache and restart the browser.

Cookies, login information and local settings
may be retained.

## 4. Opening the Designer

Open the Photobooth administration interface.

Select Designer under Plugins and use the provided
button to open the editor.

## 5. Designing templates

The editor supports:

- Rectangular and circular photo areas.
- Freeform masks with soft edges.
- Text and graphics.
- Free positioning, resizing and rotation.
- Layer management and multiple selection.
- Locking and unlocking objects.
- Alignment and distribution.
- Duplication and removal.
- Undo and redo.
- Autosave.
- Custom fonts.
- Contain and cover photo frame modes.

Detailed descriptions of the editing tools are
available in the integrated editor help.

## 6. Saving projects

Projects can be saved, reopened and edited later.

Projects and custom fonts are stored within the
Photobooth data directory:

    photobooth-designer/projects/
    photobooth-designer/fonts/

Transferred templates are stored under:

    userdata/photobooth-designer/

Starting with version 0.12.3, these paths are
derived dynamically from the Photobooth data directory.

## 7. Transferring templates

Complete the template in Designer and use the
integrated transfer function to transfer it
into Photobooth.

Check the resulting template in Photobooth and
perform a real photo capture or collage session.

Do not modify templates during an active photo session.

## 8. Updating

Uninstall the previous version using its corresponding
uninstallation script before installing the new version.

When multiple plugins are installed, observe the
tested reverse uninstallation order.

## 9. Uninstallation

    bash uninstall.sh

Saved projects, custom fonts and transferred
templates are retained.

Clear the browser cache and restart the browser.

## 10. Alternative test environment

The installer supports selecting an alternative
systemd user service:

    bash install.sh --service SERVICE_NAME

Uninstallation:

    bash uninstall.sh --service SERVICE_NAME

Without this option, the default service
photobooth-app.service is used.

## 11. Compatibility and testing

Version 0.12.3 was tested with official
Photobooth App 9.0.0 on Debian x86-64
using Python 3.11.2.

- 23 successful automated individual tests.
- 10 successful practical individual tests.
- Byte-identical restoration of all four affected
  Photobooth program files after uninstallation.

This version has not yet been retested on ARM64.

## 12. Using multiple plugins

Tested installation order:

1. OverlayAnalyzer 1.0.1
2. Designer 0.12.3
3. Live Collage 1.0.1
4. Capture Recovery 0.1.2

All 12 combined practical tests passed.

After uninstalling all four plugins in reverse order,
all twelve affected Photobooth program files were
restored byte-for-byte.

Other installation orders have not been explicitly tested.

All plugins are independent extensions.

## 13. License

See LICENSE and THIRD-PARTY-NOTICES.md.

Photobooth Designer is an independent, unofficial
Photobooth extension.
