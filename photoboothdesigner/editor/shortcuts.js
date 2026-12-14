"use strict";

// Zentrale Tastatursteuerung

(function () {

    function shortcutsBlocked(event) {

        const target = event.target;

        return (
            event.defaultPrevented ||
            event.isComposing ||
            target?.closest?.(
                "input, textarea, select, [contenteditable]"
            ) ||
            target?.isContentEditable ||
            canvas.getActiveObject()?.isEditing ||
            document.querySelector("dialog[open]") ||
            !$("fontPickerPanel").hidden ||
            storageBusy ||
            historyBusy ||
            exportBusy ||
            backgroundBusy ||
            overlayImportBusy ||
            projectBusy() ||
            layerDragActive
        );
    }

    function runAction(id) {

        const button = $(id);

        if (!button || button.disabled) return;

        closeInterfaceMenus();

        button.click();
    }

    function moveSelection(dx, dy) {

        const obj = canvas.getActiveObject();
        const selected = canvas.getActiveObjects();

        if (!obj || !selected.length) return;

        if (
            (dx && obj.lockMovementX) ||
            (dy && obj.lockMovementY)
        ) return;

        if (selected.some(item =>
            item.designerLocked ||
            (dx && item.lockMovementX) ||
            (dy && item.lockMovementY)
        )) return;

        recordHistory();

        obj.set({
            left: obj.left + dx,
            top: obj.top + dy
        });

        obj.setCoords();

        canvas.requestRenderAll();

        updateProperties();

        recordHistory();
        scheduleAutoSave();

        status("Auswahl verschoben.");
    }

    document.addEventListener("keydown", event => {

        if (shortcutsBlocked(event)) {

            if (
                (event.ctrlKey || event.metaKey) &&
                !event.altKey &&
                event.key.toLowerCase() === "g"
            ) {
                event.preventDefault();
            }

            return;
        }

        const key = event.key.toLowerCase();
        const ctrl = event.ctrlKey || event.metaKey;
        const shift = event.shiftKey;
        const alt = event.altKey;

        let action = null;

        if (ctrl && alt && !shift && key === "n") {

            action = "newDesign";

        } else if (ctrl && !alt) {

            switch (key) {

                case "o":
                    if (!shift) action = "loadDesign";
                    break;

                case "s":
                    action = shift
                        ? "projectSaveAs"
                        : "saveDesign";
                    break;

                case "z":
                    action = shift ? "redo" : "undo";
                    break;

                case "y":
                    if (!shift) action = "redo";
                    break;

                case "a":
                    if (!shift) action = "selectAll";
                    break;

                case "d":
                    if (!shift) action = "duplicate";
                    break;

                case "g":
                    action = shift
                        ? "ungroupLayers"
                        : "groupLayers";
                    break;
            }

        } else if (!ctrl && !alt && key === "delete") {

            action = "remove";
        }

        if (action) {

            event.preventDefault();

            if (event.repeat) return;

            if (
                action === "duplicate" &&
                canvas.getActiveObjects().length !== 1
            ) {
                status("Bitte ein einzelnes Objekt auswählen.");
                return;
            }

            runAction(action);

            return;
        }

        if (ctrl || alt) return;

        if (key === "escape") {

            canvas.discardActiveObject();

            backgroundSelected = false;

            canvas.requestRenderAll();

            updateProperties();
            updateLayers();

            return;
        }

        if (
            event.target?.closest?.(
                "button, summary, [role='separator'], .menu"
            )
        ) return;

        const step = shift ? 10 : 1;

        const directions = {
            arrowleft:  [-step, 0],
            arrowright: [step, 0],
            arrowup:    [0, -step],
            arrowdown:  [0, step]
        };

        if (
            directions[key] &&
            canvas.getActiveObjects().length
        ) {

            event.preventDefault();

            moveSelection(...directions[key]);
        }
    });

    console.log("Zentrale Tastatursteuerung bereit.");

})();
