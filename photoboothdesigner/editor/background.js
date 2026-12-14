"use strict";

let backgroundBusy = false;

function backgroundMode() {
    return canvas.backgroundImage?.designerBackgroundMode
        || "cover";
}

function fitBackgroundImage() {
    const image = canvas.backgroundImage;

    if (!image) return;

    const sx = designWidth / image.width;
    const sy = designHeight / image.height;

    let scaleX = sx;
    let scaleY = sy;

    const mode = backgroundMode();

    if (mode === "contain") {
        scaleX = scaleY = Math.min(sx, sy);
    }

    if (mode === "cover") {
        scaleX = scaleY = Math.max(sx, sy);
    }

    image.set({
        originX: "center",
        originY: "center",
        left: designWidth / 2,
        top: designHeight / 2,
        scaleX: scaleX,
        scaleY: scaleY,
        angle: 0,
        selectable: false,
        evented: false,
        objectCaching: false
    });

    image.canvas = canvas;
    image.setCoords();

    canvas.backgroundVpt = true;
    canvas.requestRenderAll();
}

function syncBackgroundImageControls() {
    const image = canvas.backgroundImage;

    $("removeBackgroundImage").disabled = !image;
    $("backgroundImageMode").disabled = !image;
    $("backgroundImageOpacity").disabled = !image;

    $("backgroundImageMode").value = backgroundMode();

    const opacity = image
        ? Math.round(image.opacity * 100)
        : 100;

    $("backgroundImageOpacity").value = opacity;
    $("backgroundImageOpacityValue").textContent =
        opacity + " %";

    $("backgroundImageName").textContent = image
        ? image.designerBackgroundName || "Hintergrundbild"
        : "Kein Hintergrundbild";

    $("backgroundImageName").title =
        $("backgroundImageName").textContent;
}

async function loadBackgroundImage(file) {
    if (!file || backgroundBusy ||
        storageBusy || historyBusy) return;

    if (!["image/png", "image/jpeg", "image/webp"]
            .includes(file.type)) {
        status("Nicht unterstütztes Bildformat.");
        return;
    }

    if (file.size > 30 * 1024 * 1024) {
        status("Hintergrundbild ist größer als 30 MB.");
        return;
    }

    backgroundBusy = true;

    try {
        const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;

            reader.readAsDataURL(file);
        });

        const image = await fabric.FabricImage.fromURL(data);

        if (storageBusy || historyBusy) return;

        recordHistory();

        image.designerBackgroundName = file.name;
        image.designerBackgroundMode = "cover";

        image.set({
            opacity: 1,
            selectable: false,
            evented: false
        });

        canvas.backgroundImage = image;

        fitBackgroundImage();
        syncBackgroundImageControls();

        updateLayers();

        recordHistory();
        scheduleAutoSave();

        status("Hintergrundbild geladen: " + file.name);

    } catch (error) {
        console.error(error);
        status("Bildfehler: " + error.message);

    } finally {
        backgroundBusy = false;
    }
}

function removeBackgroundImage() {
    if (backgroundBusy || storageBusy ||
        historyBusy || !canvas.backgroundImage) return;

    recordHistory();

    canvas.backgroundImage = undefined;

    syncBackgroundImageControls();

    canvas.requestRenderAll();
    updateLayers();

    recordHistory();
    scheduleAutoSave();

    status("Hintergrundbild entfernt.");
}

$("loadBackgroundImage").onclick = () => {
    $("backgroundImageFile").click();
};

$("backgroundImageFile").onchange = async event => {
    const file = event.target.files[0];

    event.target.value = "";

    await loadBackgroundImage(file);
};

$("removeBackgroundImage").onclick =
    removeBackgroundImage;

$("backgroundImageMode").onchange = () => {
    if (backgroundBusy || storageBusy ||
        historyBusy || !canvas.backgroundImage) return;

    recordHistory();

    canvas.backgroundImage.designerBackgroundMode =
        $("backgroundImageMode").value;

    fitBackgroundImage();

    recordHistory();
    scheduleAutoSave();

    status("Hintergrundbild angepasst.");
};

$("backgroundImageOpacity").oninput = () => {
    if (backgroundBusy || storageBusy ||
        historyBusy || !canvas.backgroundImage) return;

    const opacity =
        Number($("backgroundImageOpacity").value);

    canvas.backgroundImage.set(
        "opacity", opacity / 100
    );

    $("backgroundImageOpacityValue").textContent =
        opacity + " %";

    canvas.requestRenderAll();
    scheduleAutoSave();
};

$("backgroundImageOpacity").onchange = () => {
    recordHistory();
    scheduleAutoSave();
};

syncBackgroundImageControls();

console.log("Hintergrundbild v0.7.2 bereit");
