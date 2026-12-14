"use strict";

function buildFramePresets(region, overlap) {

    const points = [];

    for (let i = 0; i < region.contour.length; i += 4) {
        points.push({
            x: region.contour[i],
            y: region.contour[i + 1]
        });

        points.push({
            x: region.contour[i + 2],
            y: region.contour[i + 3]
        });
    }

    const hull = shapeConvexHull(points);

    function presetAt(angle) {

        if (!hull.length) {
            return {
                x: region.frameCenterX + 0.5,
                y: region.frameCenterY + 0.5,
                width: region.frameWidth,
                height: region.frameHeight,
                angle: region.angle
            };
        }

        const b = shapeBounds(hull, angle);

        return {
            x: b.centerX,
            y: b.centerY,
            width: Math.max(
                1, Math.ceil(b.width - 1) + 2 * overlap
            ),
            height: Math.max(
                1, Math.ceil(b.height - 1) + 2 * overlap
            ),
            angle
        };
    }

    return {
        auto: {
            x: region.frameCenterX + 0.5,
            y: region.frameCenterY + 0.5,
            width: region.frameWidth,
            height: region.frameHeight,
            angle: region.angle
        },

        straight: {
            x: region.x + region.width / 2,
            y: region.y + region.height / 2,
            width: region.width + 2 * overlap,
            height: region.height + 2 * overlap,
            angle: 0
        },

        minimum: presetAt(
            region.minimumAngle ?? region.angle
        )
    };
}

function findAnalysisOverlay() {

    const images = canvas.getObjects().filter(
        obj => obj.designerType === "image"
    );

    const selected = canvas.getActiveObject();

    if (selected?.designerType === "image" &&
        selected.designerIsOverlay) {
        return selected;
    }

    const marked = images.filter(
        obj => obj.designerIsOverlay
    );

    if (marked.length === 1) {
        return marked[0];
    }

    // Kompatibilität mit bereits analysierten Vorlagen.

    const analyzed = images.filter(
        obj => Array.isArray(obj.designerContours)
    );

    if (analyzed.length === 1) {
        return analyzed[0];
    }

    if (selected?.designerType === "image") {
        return selected;
    }

    return images.length === 1
        ? images[0]
        : null;
}

function createOverlayFrames(options = {}) {

    if (storageBusy || historyBusy ||
        overlayImportBusy || exportBusy) return;

    const objects = canvas.getObjects();

    const overlay = findAnalysisOverlay();

    if (!overlay) {
        status("Bitte eine Overlay-Grafik auswählen.");
        return;
    }

    // Skalierte Overlays sind erlaubt, sofern sie
    // die gesamte Vorlage unverzerrt in ihrer Ausrichtung
    // abdecken. Unterschiedliche X/Y-Skalierung ist erlaubt.
    const center = overlay.getCenterPoint();
    const tolerance = 0.5;

    if (
        !(overlay.width > 0) ||
        !(overlay.height > 0) ||
        !(overlay.scaleX > 0) ||
        !(overlay.scaleY > 0) ||
        Math.abs(
            overlay.width * overlay.scaleX - designWidth
        ) > tolerance ||
        Math.abs(
            overlay.height * overlay.scaleY - designHeight
        ) > tolerance ||
        overlay.angle !== 0 ||
        overlay.flipX || overlay.flipY ||
        overlay.skewX || overlay.skewY ||
        overlay.cropX || overlay.cropY ||
        Math.abs(center.x - designWidth / 2) > tolerance ||
        Math.abs(center.y - designHeight / 2) > tolerance
    ) {
        status(
            "Overlay muss die gesamte Vorlage mittig ausfüllen " +
            "(ohne Drehung, Spiegelung oder Beschnitt)."
        );
        return;
    }

    try {
        const result = analyzeOverlay(options);

        if (!result || !result.regions.length) {
            status("Keine Fotoflächen erkannt.");
            return;
        }

        const existing = objects.filter(
            obj => obj.designerType === "photo"
        );

        // Gesperrte Fotoobjekte nicht ersetzen.

        if (existing.some(obj => obj.designerLocked)) {

            status(
                "Bitte vorhandene Fotoobjekte zuerst entsperren."
            );

            return;
        }

        // Maximale Objektanzahl beachten.

        if (
            objects.length - existing.length +
            result.regions.length > 500
        ) {
            status("Maximal 500 Objekte erlaubt.");
            return;
        }

        if (existing.length && !confirm(
            "Vorhandene Fotoobjekte durch " +
            result.regions.length +
            " erkannte Fotoobjekte ersetzen?"
        )) return;

        recordHistory();

        storageBusy = true;

        try {
            canvas.discardActiveObject();

            for (const obj of existing) {
                canvas.remove(obj);
            }

            photoCounter = 0;

            overlay.designerIsOverlay = true;

            // Konturen in lokale Bildkoordinaten zurueckrechnen.
            // Fotoobjekte und Rahmen bleiben in Vorlagenkoordinaten.
            const contourScaleX =
                overlay.width / result.canvasWidth;

            const contourScaleY =
                overlay.height / result.canvasHeight;

            overlay.designerContours =
                result.regions.map(region =>
                    region.contour.map((value, index) =>
                        value * (
                            index % 2 === 0
                                ? contourScaleX
                                : contourScaleY
                        )
                    )
                );

            for (const region of result.regions) {

                let shape = "rectangle";

                if (region.shape === "kreis") {
                    shape = "circle";
                } else if (region.shape === "oval") {
                    shape = "ellipse";
                }

                const photo = addPhoto(
                    shape, null, region.shape
                );

                photo.set({
                    left: region.frameCenterX + 0.5,
                    top: region.frameCenterY + 0.5,
                    scaleX: region.frameWidth / photo.width,
                    scaleY: region.frameHeight / photo.height,
                    angle: region.angle
                });

                photo.designerFrameMode = "auto";

                photo.designerFramePresets =
                    buildFramePresets(
                        region, result.overlap
                    );

                photo.setCoords();

                const order = canvas.getObjects();

                let overlayIndex = order.indexOf(overlay);

                // Unterhalb der gesamten Overlay-Gruppe
                // einfuegen, nicht zwischen Gruppenmitgliedern.

                if (overlay.designerGroupId) {

                    const firstMember = order.findIndex(
                        obj => obj.designerGroupId ===
                            overlay.designerGroupId
                    );

                    if (firstMember >= 0) {
                        overlayIndex = firstMember;
                    }
                }

                canvas.moveObjectTo(photo, overlayIndex);
            }

            canvas.discardActiveObject();

            updateCanvas();
            updateProperties();
            updateLayers();
            updateAlignmentButtons();

            canvas.requestRenderAll();

        } finally {
            storageBusy = false;
        }

        recordHistory();
        scheduleAutoSave();

        status(
            result.regions.length +
            " Fotoobjekte automatisch erstellt."
        );

    } catch (error) {
        console.error(error);
        status("Analysefehler: " + error.message);
    }
}

function resetOverlayAnalysisOptions() {
    $("oaAlpha").value = 128;
    $("oaMinArea").value = 0.5;
    $("oaOverlap").value = 5;
    $("oaIgnoreEdge").checked = true;
}

function openOverlayAnalysisDialog() {
    if (storageBusy || historyBusy ||
        overlayImportBusy || exportBusy) return;

    if (!findAnalysisOverlay()) {
        status("Bitte eine Overlay-Grafik auswählen.");
        return;
    }

    $("overlayAnalysisDialog").showModal();
}

$("analyzeOverlay").onclick = openOverlayAnalysisDialog;

$("oaReset").onclick = resetOverlayAnalysisOptions;

$("oaCancel").onclick = () => {
    $("overlayAnalysisDialog").close();
};



$("overlayAnalysisForm").onsubmit = event => {
    event.preventDefault();

    const options = {
        alphaThreshold: Number($("oaAlpha").value),
        minAreaPercent: Number($("oaMinArea").value),
        overlap: Number($("oaOverlap").value),
        ignoreEdge: $("oaIgnoreEdge").checked
    };

    $("overlayAnalysisDialog").close();

    createOverlayFrames(options);
};

console.log("Direkte Overlay-Analyse v0.8.8 bereit");
