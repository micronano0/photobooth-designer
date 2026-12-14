"use strict";

async function applyFrameMode(mode) {

    if (storageBusy || historyBusy ||
        overlayImportBusy || exportBusy) return;

    const obj = canvas.getActiveObject();

    if (!obj ||
        obj.designerType !== "photo" ||
        obj.designerLocked ||
        canvas.getActiveObjects().length !== 1) {
        return;
    }

    if (!["auto", "straight", "minimum", "manual"]
        .includes(mode)) return;

    const preset = obj.designerFramePresets?.[mode];

    if (mode !== "manual" && !preset) return;

    const snapshot = preset
        ? FreeformSoftEdgeController.capture(obj)
        : null;

    recordHistory();

    if (preset) {

        obj.set({
            left: preset.x,
            top: preset.y,
            scaleX: preset.width / obj.width,
            scaleY: preset.height / obj.height,
            angle: preset.angle
        });

        obj.setCoords();
    }

    obj.designerFrameMode = mode;

    if (snapshot) {

        try {
            await FreeformSoftEdgeController.refresh(snapshot);
        } catch (error) {
            return;
        }
    }

    updateProperties();
    updateLayers();

    canvas.requestRenderAll();

    recordHistory();
    scheduleAutoSave();

    const label = $("frameMode").selectedOptions[0].text;

    status("Ausrichtung: " + label);
}

$("frameMode").addEventListener("change", event => {
    applyFrameMode(event.target.value).catch(error => {

        console.error(error);

        updateProperties();

        status(
            "Ausrichtung fehlgeschlagen: " +
            error.message
        );
    });
});

// Bei direkter Mausbearbeitung auf Manuell wechseln.

function markFrameManual({target}) {

    if (!target || storageBusy || historyBusy) return;

    const objects = target.type === "activeselection"
        ? target.getObjects()
        : [target];

    for (const obj of objects) {

        if (obj.designerType === "photo") {
            obj.designerFrameMode = "manual";
        }
    }

    updateProperties();
}

canvas.on("object:moving", markFrameManual);
canvas.on("object:scaling", markFrameManual);
canvas.on("object:rotating", markFrameManual);

console.log("Ausrichtungsmodi v0.8.10 bereit");
