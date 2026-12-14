"use strict";

function setLayerStates(items, action, value) {

    if (
        historyBusy ||
        storageBusy ||
        exportBusy ||
        backgroundBusy ||
        overlayImportBusy ||
        projectBusy() ||
        layerDragActive ||
        inlineRenameActive
    ) return false;

    if (!["lock", "visibility"].includes(action)) {
        return false;
    }

    const targets = new Set(items);

    const changed = canvas.getObjects().filter(obj => {

        if (!targets.has(obj)) return false;

        return action === "lock"
            ? !!obj.designerLocked !== value
            : !!obj.visible !== value;
    });

    if (!changed.length) return false;

    const previousSelection = [
        ...canvas.getActiveObjects()
    ];

    recordHistory();

    canvas.discardActiveObject();

    for (const obj of changed) {

        if (action === "lock") {

            obj.designerLocked = value;

        } else {

            obj.set("visible", value);
        }

        applyLayerState(obj);
    }

    const remaining = previousSelection.filter(obj =>
        canvas.getObjects().includes(obj) &&
        obj.visible &&
        !obj.designerLocked
    );

    restoreSelection(remaining);

    updateAlignmentButtons();

    recordHistory();
    scheduleAutoSave();

    const message = action === "lock"
        ? (value ? "gesperrt" : "entsperrt")
        : (value ? "eingeblendet" : "ausgeblendet");

    status(
        changed.length === 1
            ? changed[0].designerName + ": " + message
            : changed.length + " Ebenen " + message + "."
    );

    return true;
}

console.log("Gemeinsame Ebenenstatusverwaltung bereit.");
