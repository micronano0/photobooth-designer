# Photobooth Designer 0.12.3

A graphical template and collage editor for Photobooth App 9.0.0.

[Deutsches Handbuch](HANDBUCH_DE.md) |
[English manual](MANUAL_EN.md)

## Features

- Graphical editing of photo templates and collages.
- Freely positioned photo frames, text and graphics.
- Rectangular, circular and freeform photo areas.
- Soft-edge masks.
- Layer management, alignment and distribution.
- Undo, redo and autosave.
- Project storage and custom fonts.
- Direct transfer of templates into Photobooth.
- Integrated editor help.

## Installation

Extract the release archive and run the following commands
as the Photobooth user, without sudo:

    bash install.sh

Clear the browser cache and restart the browser.

Open the Photobooth administration interface, select
Designer and open the editor.

## Uninstallation

    bash uninstall.sh

Saved projects, custom fonts and transferred templates
are retained.

## Compatibility

This release targets official Photobooth App 9.0.0.

Version 0.12.3 was tested on Debian x86-64 with Python 3.11.2.
This version has not yet been retested on ARM64.

Test results:

- 23 successful automated individual tests.
- 10 successful practical individual tests.
- 12 successful combined practical tests with all four plugins.

Tested installation order:

1. OverlayAnalyzer 1.0.1
2. Designer 0.12.3
3. Live Collage 1.0.1
4. Capture Recovery 0.1.2

Uninstallation was tested in reverse order.
Other installation orders have not been explicitly tested.

All plugins are independent extensions.

## Updating

Uninstall the previous version using its corresponding
uninstallation script before installing the new version.

Observe the tested reverse uninstallation order when
multiple plugins are installed.

Clear the browser cache and restart the browser.

## License

See LICENSE and THIRD-PARTY-NOTICES.md.

This is an independent, unofficial Photobooth extension.
