"use strict";

function addBottomRotationControl(obj) {

    if (!obj?.controls?.mtr ||
        obj.controls.mtrBottom) return;

    const original = obj.controls.mtr;

    obj.controls = {
        ...obj.controls,

        mtrBottom: new fabric.Control({
            ...original,
            x: 0,
            y: 0.5,
            offsetX: 0,
            offsetY: 40,
            withConnection: true
        })
    };

    obj.setCoords();
}

canvas.on("object:added", ({target}) => {
    addBottomRotationControl(target);
});

function updateRotationControls() {

    for (const obj of canvas.getObjects()) {
        addBottomRotationControl(obj);
    }

    addBottomRotationControl(
        canvas.getActiveObject()
    );
}

canvas.on("selection:created", updateRotationControls);
canvas.on("selection:updated", updateRotationControls);

updateRotationControls();
canvas.requestRenderAll();

console.log("Zweiter Drehgriff v0.8.11 bereit");
