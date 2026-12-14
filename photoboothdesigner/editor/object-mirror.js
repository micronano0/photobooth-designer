"use strict";

function canMirrorObjects(objects) {

    return objects.length > 0 &&
        objects.every(obj =>
            canvas.getObjects().includes(obj) &&
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false
        );
}

function mirrorObjects(axis, objects = canvas.getActiveObjects()) {

    if (groupActionBusy()) return;

    if (!["x", "y"].includes(axis)) return;

    objects = [...new Set(objects)];

    if (!canMirrorObjects(objects)) {

        status("Spiegelung nicht möglich: Ebenen prüfen.");
        return;
    }

    recordHistory();

    canvas.discardActiveObject();

    const bounds = alignmentUnitBounds(objects);

    const cx = bounds.centerX;
    const cy = bounds.centerY;

    for (const obj of objects) {

        const matrix = obj.calcTransformMatrix();

        const reflection = axis === "x"
            ? [-1, 0, 0, 1, 2 * cx, 0]
            : [1, 0, 0, -1, 0, 2 * cy];

        const transformed =
            fabric.util.multiplyTransformMatrices(
                reflection,
                matrix
            );

        fabric.util.applyTransformToObject(
            obj,
            transformed
        );

        obj.setCoords();
        obj.dirty = true;
    }

    backgroundSelected = false;

    clearGuides();

    restoreSelection(objects);

    updateAlignmentButtons();

    canvas.requestRenderAll();

    recordHistory();
    scheduleAutoSave();

    status(
        objects.length +
        (objects.length === 1 ? " Objekt" : " Objekte") +
        (axis === "x"
            ? " horizontal gespiegelt."
            : " vertikal gespiegelt.")
    );
}

function updateMirrorButtons() {

    const objects = canvas.getActiveObjects();

    const enabled = canMirrorObjects(objects);

    $("mirrorHorizontal").disabled = !enabled;
    $("mirrorVertical").disabled = !enabled;

    $("menuMirrorHorizontal").disabled = !enabled;
    $("menuMirrorVertical").disabled = !enabled;

}

$("mirrorHorizontal").onclick = () => mirrorObjects("x");
$("mirrorVertical").onclick = () => mirrorObjects("y");

const mirrorOriginalUpdateProperties = updateProperties;

updateProperties = function (...args) {

    const result =
        mirrorOriginalUpdateProperties.apply(this, args);

    updateMirrorButtons();

    return result;
};

updateMirrorButtons();

console.log("Objektspiegelung bereit.");
