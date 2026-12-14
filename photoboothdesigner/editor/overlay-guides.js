"use strict";

const openingPathCache = new WeakMap();

function getOpeningPath(contours) {
    let path = openingPathCache.get(contours);

    if (path) return path;

    path = new Path2D();

    for (const edges of contours) {
        for (let i = 0; i < edges.length; i += 4) {
            path.moveTo(edges[i], edges[i + 1]);
            path.lineTo(edges[i + 2], edges[i + 3]);
        }
    }

    openingPathCache.set(contours, path);

    return path;
}

function drawOpeningContours(ctx, zoom) {

    for (const obj of canvas.getObjects()) {

        if (!obj.visible ||
            obj.designerType !== "image" ||
            !Array.isArray(obj.designerContours)) {
            continue;
        }

        ctx.save();

        ctx.transform(...obj.calcTransformMatrix());

        ctx.translate(
            -obj.width / 2 - (obj.cropX || 0),
            -obj.height / 2 - (obj.cropY || 0)
        );

        ctx.strokeStyle = "#ffff00";

        ctx.lineWidth = 1.5 / (
            zoom * Math.max(
                Math.abs(obj.scaleX),
                Math.abs(obj.scaleY),
                0.001
            )
        );

        ctx.lineCap = "square";

        ctx.stroke(
            getOpeningPath(obj.designerContours)
        );

        ctx.restore();
    }
}

function drawPhotoFrames(ctx, zoom) {

    for (const obj of canvas.getActiveObjects()) {

        if (!obj.visible ||
            obj.designerType !== "photo") {
            continue;
        }

        const points = obj.getCoords();

        if (points.length !== 4) continue;

        ctx.save();

        ctx.strokeStyle = "#39ff14";
        ctx.lineWidth = 1.5 / zoom;

        if (obj.designerLocked) {
            ctx.setLineDash([5 / zoom, 4 / zoom]);
        }

        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);

        for (let i = 1; i < points.length; i++) {
            ctx.lineTo(points[i].x, points[i].y);
        }

        ctx.closePath();
        ctx.stroke();

        ctx.restore();
    }
}

canvas.on("after:render", ({ctx}) => {

    const zoom = canvas.getZoom();

    ctx.save();

    ctx.transform(...canvas.viewportTransform);

    ctx.beginPath();
    ctx.rect(0, 0, designWidth, designHeight);
    ctx.clip();

    if ($("showOpeningContours").checked) {
        drawOpeningContours(ctx, zoom);
    }

    if ($("showPhotoFrames").checked) {
        drawPhotoFrames(ctx, zoom);
    }

    ctx.restore();
});

function updatePhotoFrameControls() {

    const enabled = $("showPhotoFrames").checked;

    for (const obj of canvas.getObjects()) {

        if (obj.designerType !== "photo") continue;

        obj.borderColor = enabled
            ? "#39ff14"
            : "#2479bd";

        obj.cornerStrokeColor = enabled
            ? "#39ff14"
            : "#2479bd";
    }

    canvas.requestRenderAll();
}

$("showOpeningContours").addEventListener(
    "change",
    () => canvas.requestRenderAll()
);

$("showPhotoFrames").addEventListener(
    "change",
    updatePhotoFrameControls
);

console.log("Overlay-Bearbeitungshilfen v0.8.9 bereit");
