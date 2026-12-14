"use strict";

const FreeformPhoto = (() => {

    const COLOR = [155, 105, 207];

    async function prepare(source, regions) {

        if (!regions.length) {
            throw new Error("Keine Fotoflaechen ausgewaehlt.");
        }

        if (canvas.getObjects().length + regions.length > 500) {
            throw new Error("Maximal 500 Objekte erlaubt.");
        }

        const matrix = source.calcTransformMatrix();

        const transform =
            fabric.util.qrDecompose(matrix);

        const photos = [];

        for (const region of regions) {

            const surface = document.createElement("canvas");

            surface.width = region.width;
            surface.height = region.height;

            const ctx = surface.getContext("2d");

            const image = ctx.createImageData(
                region.width,
                region.height
            );

            for (let i = 0; i < region.alpha.length; i++) {

                const p = i * 4;

                image.data[p] = COLOR[0];
                image.data[p + 1] = COLOR[1];
                image.data[p + 2] = COLOR[2];
                image.data[p + 3] = region.alpha[i];
            }

            ctx.putImageData(image, 0, 0);

            const photo = await fabric.FabricImage.fromURL(
                surface.toDataURL("image/png")
            );

            const local = new fabric.Point(
                region.x + region.width / 2 -
                    source.width / 2 - (source.cropX || 0),

                region.y + region.height / 2 -
                    source.height / 2 - (source.cropY || 0)
            );

            const center = fabric.util.transformPoint(
                local, matrix
            );

            photo.set({
                originX: "center",
                originY: "center",
                left: center.x,
                top: center.y,
                scaleX: Math.abs(transform.scaleX),
                scaleY: Math.abs(transform.scaleY),
                flipX: transform.scaleX < 0,
                flipY: transform.scaleY < 0,
                skewX: transform.skewX || 0,
                angle: transform.angle,
                strokeWidth: 0,
                opacity: 1,
                cornerColor: "#ffffff",
                cornerStrokeColor: "#2479bd",
                borderColor: "#2479bd",
                transparentCorners: false,
                cornerSize: 10,
                lockScalingFlip: true
            });

            photo.designerType = "photo";
            photo.designerShape = "freeform";
            photo.designerDetectedShape = "freeform";
            photo.designerFrameMode = "manual";
            photo.designerLocked = false;
            photo.designerId = newDesignerId();

            photos.push(photo);
        }

        return photos;
    }

    function insert(source, photos) {

        let index = source === canvas.backgroundImage
            ? 0
            : canvas.getObjects().indexOf(source) + 1;

        canvas.discardActiveObject();

        for (const photo of photos) {

            photo.designerName =
                "Freiform " + (++photoCounter);

            canvas.insertAt(index++, photo);

            applyLayerState(photo);
            photo.setCoords();
        }

        backgroundSelected = false;

        canvas.setActiveObject(photos[0]);

        updateProperties();
        updateLayers();
        updateAlignmentButtons();

        canvas.requestRenderAll();
    }

    return {prepare, insert};

})();

console.log("Freiform-Fotoplatzhalter bereit.");
