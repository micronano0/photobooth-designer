"use strict";

function createCollageData() {

    const photos = canvas.getObjects().filter(
        obj => obj.designerType === "photo" &&
               obj.visible
    );

    if (!photos.length) {
        throw new Error(
            "Keine sichtbaren Fotoobjekte vorhanden."
        );
    }

    const definitions = photos.map((obj, index) => {

        const center = obj.getCenterPoint();

        const width = Math.round(
            obj.width * Math.abs(obj.scaleX)
        );

        const height = Math.round(
            obj.height * Math.abs(obj.scaleY)
        );

        const x = Math.round(center.x - width / 2);
        const y = Math.round(center.y - height / 2);

        const angle = Math.round(
            ((-obj.angle % 360) + 540) % 360 - 180
        );

        if (
            ![x, y, width, height, angle]
                .every(Number.isFinite) ||
            width < 1 || height < 1
        ) {
            throw new Error(
                obj.designerName +
                ": Ungueltige Geometrie."
            );
        }

        if (x < 0 || y < 0) {
            throw new Error(
                obj.designerName +
                ": X oder Y ist negativ."
            );
        }

        if (Math.abs(obj.skewX || 0) > 0.000001 ||
            Math.abs(obj.skewY || 0) > 0.000001) {
            throw new Error(
                obj.designerName +
                ": Nicht unterstuetzte Transformation."
            );
        }

        const ellipse =
            obj.designerShape === "circle" ||
            obj.designerShape === "ellipse";

        // Namen des Fotoplatzhalters uebernehmen.

        const photoName =
            String(obj.designerName || "").trim() ||
            "Bild" + (index + 1);

        return {
            description:
                photoName +
                (ellipse ? " [ellipse]" : ""),

            predefined_image: null,
            image_filter: "original",

            pos_x: x,
            pos_y: y,
            pos_z: index,

            width: width,
            height: height,
            rotate: angle
        };
    });

    return {
        canvas_width: designWidth,
        canvas_height: designHeight,
        merge_definition: definitions
    };
}

function downloadCollageJSON() {
    if (!canSaveOrExport()) return;


    if (exportBusy || storageBusy ||
        historyBusy || overlayImportBusy) return;

    try {

        // Mehrfachauswahl vor der Geometrieermittlung
        // aufloesen, damit globale Koordinaten vorliegen.

        canvas.discardActiveObject();
        canvas.requestRenderAll();

        const result = createCollageData();

        const json = JSON.stringify(result, null, 4);

        const blob = new Blob(
            [json],
            {type: "application/json"}
        );

        const filename = overlayFilename()
            .replace(/\.png$/i, ".collage.json");

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = filename;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(
            () => URL.revokeObjectURL(url),
            10000
        );

        console.log("Collage-Export:", result);
        console.table(result.merge_definition);

        status(
            "Collage exportiert: " +
            result.merge_definition.length +
            " Fotos | " +
            designWidth + " × " +
            designHeight + " px"
        );

    } catch (error) {

        console.error(error);
        status("Collage-Exportfehler: " + error.message);
    }
}

$("exportCollageJSON").onclick = downloadCollageJSON;

console.log("Collage-Datenexport v0.9.0 bereit");
