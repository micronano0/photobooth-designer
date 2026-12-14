"use strict";

async function downloadDesignPackage() {
    if (!canSaveOrExport()) return;


    if (exportBusy || storageBusy ||
        historyBusy || overlayImportBusy) return;

    exportBusy = true;

    const previousPointerEvents =
        document.body.style.pointerEvents;

    try {

        document.body.style.pointerEvents = "none";

        status("Vorlagenpaket wird erstellt ...");

        canvas.discardActiveObject();
        canvas.requestRenderAll();

        const name = overlayFilename()
            .replace(/\.png$/i, "");

        // Alle Daten aus demselben Projektzustand.

        const collage = createCollageData();

        const project = serializeDesign();

        const png = await createOverlayPNG();

        const zip = new JSZip();

        zip.file(
            name + ".png",
            png
        );

        zip.file(
            name + ".collage.json",
            JSON.stringify(collage, null, 4)
        );

        zip.file(
            name + ".json",
            typeof project === "string"
                ? project
                : JSON.stringify(project, null, 4)
        );

        const blob = await zip.generateAsync(
            {
                type: "blob",
                compression: "DEFLATE",
                compressionOptions: {
                    level: 6
                }
            },
            progress => {
                status(
                    "ZIP wird erstellt: " +
                    Math.round(progress.percent) + " %"
                );
            }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = name + ".zip";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(
            () => URL.revokeObjectURL(url),
            10000
        );

        status(
            "Vorlagenpaket exportiert | " +
            collage.merge_definition.length +
            " Fotos | 3 Dateien | " +
            (blob.size / 1024 / 1024).toFixed(2) +
            " MB"
        );

    } catch (error) {

        console.error(error);

        status(
            "ZIP-Exportfehler: " + error.message
        );

    } finally {

        document.body.style.pointerEvents =
            previousPointerEvents;

        exportBusy = false;
    }
}

$("exportDesignPackage").onclick =
    downloadDesignPackage;

console.log("ZIP-Export v0.9.1 bereit");
