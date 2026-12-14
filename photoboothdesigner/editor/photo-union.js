"use strict";

const PhotoUnion = (() => {

    function canMerge(items) {

        if (!Array.isArray(items) || items.length < 2) {
            return false;
        }

        const objects = canvas.getObjects();

        if (!items.every(obj =>
            objects.includes(obj) &&
            obj.designerType === "photo" &&
            obj.visible &&
            !obj.designerLocked &&
            !obj.designerGroupId
        )) return false;

        const indices = items.map(
            obj => objects.indexOf(obj)
        );

        const first = Math.min(...indices);
        const last = Math.max(...indices);

        return last - first + 1 === items.length;
    }


    async function createMask(items) {

        const surface = document.createElement("canvas");

        surface.width = designWidth;
        surface.height = designHeight;

        const ctx = surface.getContext("2d", {
            willReadFrequently: true
        });

        const output = new fabric.StaticCanvas(surface, {
            width: designWidth,
            height: designHeight,
            enableRetinaScaling: false,
            renderOnAddRemove: false
        });

        try {

            const definitions = items.map(obj => {

                const data = obj.toObject();

                data.fill = "#9b69cf";
                data.stroke = null;
                data.strokeWidth = 0;
                data.opacity = 1;
                data.objectCaching = false;
                data.globalCompositeOperation =
                    "source-over";

                return data;
            });

            await output.loadFromJSON({
                objects: definitions
            });

            output.setViewportTransform([
                1, 0, 0, 1, 0, 0
            ]);

            output.renderAll();

            const pixels = ctx.getImageData(
                0, 0, designWidth, designHeight
            );

            let left = designWidth;
            let top = designHeight;
            let right = 0;
            let bottom = 0;

            for (let y = 0; y < designHeight; y++) {

                for (let x = 0; x < designWidth; x++) {

                    const i =
                        (y * designWidth + x) * 4;

                    if (pixels.data[i + 3] === 0) {
                        continue;
                    }

                    pixels.data[i] = 155;
                    pixels.data[i + 1] = 105;
                    pixels.data[i + 2] = 207;

                    left = Math.min(left, x);
                    top = Math.min(top, y);
                    right = Math.max(right, x + 1);
                    bottom = Math.max(bottom, y + 1);
                }
            }

            if (right <= left || bottom <= top) {
                throw new Error(
                    "Keine sichtbare Fotoflaeche vorhanden."
                );
            }

            const mask = document.createElement("canvas");

            mask.width = right - left;
            mask.height = bottom - top;

            mask.getContext("2d").putImageData(
                pixels, -left, -top
            );

            return {
                x: left,
                y: top,
                width: mask.width,
                height: mask.height,
                url: mask.toDataURL("image/png")
            };

        } finally {

            await output.dispose();
        }
    }


    async function merge(items) {

        if (!canMerge(items)) {
            throw new Error(
                "Bitte zusammenhaengende, ungesperrte " +
                "Fotoebenen ohne Gruppierung auswaehlen."
            );
        }

        if (!canSaveOrExport()) return;

        if (historyBusy || storageBusy || exportBusy) {
            return;
        }

        canvas.discardActiveObject();

        const originalObjects = canvas.getObjects().slice();

        const selected = originalObjects.filter(
            obj => items.includes(obj)
        );

        const index = originalObjects.indexOf(
            selected[0]
        );

        recordHistory();

        const previousInert = document.body.inert;

        storageBusy = true;
        historyBusy = true;

        document.body.inert = true;

        updateHistoryButtons();

        let changed = false;
        let success = false;

        try {

            status("Fotoformen werden zusammengefuehrt ...");

            const mask = await createMask(selected);

            const photo =
                await fabric.FabricImage.fromURL(mask.url);

            photo.set({

                originX: "center",
                originY: "center",

                left: mask.x + mask.width / 2,
                top: mask.y + mask.height / 2,

                strokeWidth: 0,
                opacity: 1,

                cornerColor: "#ffffff",
                cornerStrokeColor: "#2479bd",
                borderColor: "#2479bd",
                transparentCorners: false,
                cornerSize: 10,
                lockScalingFlip: true,

                designerType: "photo",
                designerShape: "freeform",
                designerDetectedShape: "freeform",
                designerFrameMode: "manual",
                designerLocked: false,
                designerId: newDesignerId(),

                designerName:
                    "Freiform " + (++photoCounter)
            });

            changed = true;

            for (const obj of selected) {
                canvas.remove(obj);
            }

            canvas.insertAt(index, photo);

            applyLayerState(photo);

            photo.setCoords();

            backgroundSelected = false;

            canvas.setActiveObject(photo);

            success = true;

        } catch (error) {

            if (changed) {

                try {

                    canvas.discardActiveObject();

                    for (const obj of canvas.getObjects().slice()) {
                        canvas.remove(obj);
                    }

                    for (const obj of originalObjects) {
                        canvas.add(obj);
                        obj.setCoords();
                    }

                } catch (rollbackError) {

                    autoSaveRecoveryBlocked = true;

                    console.error(rollbackError);

                    throw new Error(
                        "Wiederherstellung fehlgeschlagen. " +
                        "Speichern und Export gesperrt."
                    );
                }
            }

            throw error;

        } finally {

            storageBusy = false;
            historyBusy = false;

            document.body.inert = previousInert;

            updateHistoryButtons();
            updateProperties();
            updateLayers();
            updateAlignmentButtons();

            canvas.requestRenderAll();
        }

        if (success) {

            recordHistory();
            scheduleAutoSave();

            status(
                selected.length +
                " Fotoformen zu einer Freiform vereinigt."
            );
        }
    }

    return {canMerge, merge};

})();

console.log("Fotoformen-Zusammenfuehrung bereit.");
