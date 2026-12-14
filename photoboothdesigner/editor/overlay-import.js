"use strict";

let overlayImportBusy = false;

async function importOverlay(file) {
    if (!file || overlayImportBusy ||
        storageBusy || historyBusy) return;

    if (file.type !== "image/png") {
        status("Bitte eine PNG-Datei auswählen.");
        return;
    }

    if (file.size > 30 * 1024 * 1024) {
        status("Overlay ist größer als 30 MB.");
        return;
    }

    overlayImportBusy = true;

    try {
        status("Overlay wird geladen ...");

        const data = await new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;

            reader.readAsDataURL(file);
        });

        const image = await fabric.FabricImage.fromURL(data);

        const w = image.width;
        const h = image.height;

        if (w < 100 || h < 100 ||
            w > 8000 || h > 8000) {
            throw new Error(
                "Bildgröße außerhalb von 100 bis 8000 Pixel."
            );
        }

        if (storageBusy || historyBusy) return;

        if (!await confirmProjectChange()) return;

        recordHistory();

        storageBusy = true;

        try {
            canvas.discardActiveObject();
            canvas.clear();

            canvas.backgroundImage = undefined;
            canvas.backgroundColor = "rgba(0,0,0,0)";

            designWidth = w;
            designHeight = h;

            photoCounter = 0;
            textCounter = 0;
            imageCounter = 1;

            $("width").value = w;
            $("height").value = h;

            $("designName").value =
                file.name.replace(/\.png$/i, "")
                    .slice(0, 120);

            image.set({
                left: w / 2,
                top: h / 2,
                originX: "center",
                originY: "center",
                scaleX: 1,
                scaleY: 1,
                angle: 0,
                opacity: 1,
                strokeWidth: 0
            });

            image.designerName = file.name.slice(0, 120);
            image.designerType = "image";
        image.designerIsOverlay = true;
            image.designerShape = "image";
            image.designerLocked = true;

            canvas.add(image);

            applyLayerState(image);

            syncBackgroundControls();
            syncBackgroundImageControls();

            updateCanvas();
            updateProperties();
            updateLayers();
            updateAlignmentButtons();

            canvas.requestRenderAll();

        } finally {
            storageBusy = false;
        }

        currentServerProject = null;

        resetHistory();
        autoSave();

        status(
            "Overlay importiert: " +
            file.name + " | " +
            w + " × " + h + " px"
        );

    } catch (error) {
        console.error(error);
        status("Importfehler: " + error.message);

    } finally {
        overlayImportBusy = false;
    }
}

$("importOverlay").onclick = () => {
    $("overlayImportFile").click();
};

$("overlayImportFile").onchange = async event => {
    const file = event.target.files[0];

    event.target.value = "";

    await importOverlay(file);
};

console.log("Overlay-Import v0.8.0 bereit");
