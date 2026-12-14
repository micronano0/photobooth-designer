"use strict";

let exportBusy = false;
let exportPreviewURL = null;

async function createOverlayPNG() {
    const element = document.createElement("canvas");

    const output = new fabric.StaticCanvas(element, {
        width: designWidth,
        height: designHeight,
        enableRetinaScaling: false,
        renderOnAddRemove: false
    });

    try {
        const data = canvas.toObject([
            "designerName",
            "designerType",
            "designerShape",
            "designerLocked"
        ]);

        // Fotoobjekte stanzen transparente Bereiche
        // aus den darunterliegenden Ebenen aus.

        for (const obj of data.objects) {
            if (obj.designerType === "photo") {
                obj.globalCompositeOperation =
                    "destination-out";

                obj.fill = "#000000";
                obj.stroke = null;
                obj.strokeWidth = 0;
                obj.opacity = 1;
                obj.objectCaching = false;
            }
        }

        // Schriftarten vor Rekonstruktion der Textobjekte laden.

        await ensureDesignFonts(data);

        await output.loadFromJSON(data);

        output.setDimensions({
            width: designWidth,
            height: designHeight
        });

        output.setViewportTransform([
            1, 0, 0, 1, 0, 0
        ]);

        output.renderAll();

        return await new Promise((resolve, reject) => {
            output.lowerCanvasEl.toBlob(blob => {
                if (blob) {
                    resolve(blob);
                } else {
                    reject(new Error(
                        "PNG konnte nicht erstellt werden."
                    ));
                }
            }, "image/png");
        });

    } finally {
        await output.dispose();
    }
}

function overlayFilename() {
    const name = $("designName").value.trim()
        .replace(/[\\/:*?"<>|]/g, "_")
        .replace(/\.png$/i, "");

    return (name || "Fotobox-Vorlage") + ".png";
}

async function downloadOverlayPNG() {
    if (!canSaveOrExport()) return;

    if (exportBusy || storageBusy || historyBusy) return;

    exportBusy = true;

    try {
        status("PNG wird erstellt ...");

        const blob = await createOverlayPNG();
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = overlayFilename();

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 10000);

        status(
            "PNG exportiert: " +
            designWidth + " × " + designHeight +
            " px | " +
            (blob.size / 1024 / 1024).toFixed(2) +
            " MB"
        );

    } catch (error) {
        console.error(error);
        status("Exportfehler: " + error.message);

    } finally {
        exportBusy = false;
    }
}

async function showOverlayPreview() {
    if (!canSaveOrExport()) return;

    if (exportBusy || storageBusy || historyBusy) return;

    exportBusy = true;

    try {
        status("Exportvorschau wird erstellt ...");

        const blob = await createOverlayPNG();

        if (exportPreviewURL) {
            URL.revokeObjectURL(exportPreviewURL);
        }

        exportPreviewURL = URL.createObjectURL(blob);

        $("exportPreviewImage").src = exportPreviewURL;

        $("exportPreviewInfo").textContent =
            designWidth + " × " + designHeight +
            " px | PNG | " +
            (blob.size / 1024 / 1024).toFixed(2) +
            " MB";

        $("exportPreviewDialog").showModal();

        status("Exportvorschau bereit.");

    } catch (error) {
        console.error(error);
        status("Vorschaufehler: " + error.message);

    } finally {
        exportBusy = false;
    }
}

$("exportPNG").onclick = downloadOverlayPNG;
$("previewPNG").onclick = showOverlayPreview;

$("closeExportPreview").onclick = () => {
    $("exportPreviewDialog").close();
};

$("savePreviewPNG").onclick = () => {
    if (!exportPreviewURL) return;

    const link = document.createElement("a");

    link.href = exportPreviewURL;
    link.download = overlayFilename();

    document.body.appendChild(link);
    link.click();
    link.remove();
};

$("exportPreviewDialog").addEventListener("close", () => {
    $("exportPreviewImage").removeAttribute("src");

    if (exportPreviewURL) {
        URL.revokeObjectURL(exportPreviewURL);
        exportPreviewURL = null;
    }
});

console.log("PNG-Export v0.7.0 bereit");
