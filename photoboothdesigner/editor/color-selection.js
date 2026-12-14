"use strict";

// Farbpipette direkt auf der Arbeitsflaeche

(function () {

    let source = null;
    let pixels = null;
    let selectedColors = [];
    let originalElement = null;
    let originalPixels = null;
    let previewCanvas = null;
    let previewTimer = null;
    let previewActive = false;
    let applying = false;
    let currentMask = null;

    const pipetteCursor =
        'url("data:image/svg+xml,' +
        encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" ' +
            'width="32" height="32" viewBox="0 0 32 32">' +
            '<path d="M3 29L5 22L20 7L25 12L10 27Z" ' +
            'fill="white" stroke="black" stroke-width="1.5"/>' +
            '<path d="M17 7L25 15L30 10L22 2Z" ' +
            'fill="#777" stroke="black" stroke-width="1.5"/>' +
            '</svg>'
        ) +
        '") 3 29, crosshair';

    const imageTools = document.createElement("div");

    imageTools.id = "imageEditingProperties";
    imageTools.hidden = true;

    imageTools.innerHTML = `
        <hr>
        <h3>Bildbearbeitung</h3>
        <button id="openColorTool" type="button"
                class="image-tool-button">
            <svg viewBox="0 0 24 24" width="17" height="17"
                 fill="none" stroke="currentColor"
                 stroke-width="1.6">
                <path d="m14 5 5 5M3 21l2-6L17 3
                         a2 2 0 0 1 4 4L9 19Z"/>
            </svg>
            Farbe freistellen …
        </button>
    `;

    $("propertiesPanel").appendChild(imageTools);

    function getImageSource() {

        if (backgroundSelected) {
            return canvas.backgroundImage || null;
        }

        const obj = canvas.getActiveObject();

        if (
            canvas.getActiveObjects().length === 1 &&
            obj?.designerType === "image" &&
            obj.visible &&
            !obj.designerLocked
        ) return obj;

        return null;
    }

    function syncImageTools() {
        imageTools.hidden = !!source || !getImageSource();
    }

    $("openColorTool").onclick = () => {
        openColorSelection(getImageSource());
    };

    const panel = document.createElement("div");

    panel.id = "colorSelectionProperties";
    panel.hidden = true;

    panel.innerHTML = `
        <h3>Farbe freistellen</h3>

        <p id="colorSourceName"></p>

        <hr>

        <h3>Ausgewählte Farben
            (<span id="colorCount">0</span>)
        </h3>

        <table class="color-selection-table">
            <thead>
                <tr>
                    <th>Farbe</th>
                    <th>HEX</th>
                    <th>RGB</th>
                    <th></th>
                </tr>
            </thead>
            <tbody id="colorSelectionRows"></tbody>
        </table>

        <p id="colorSelectionHint">
            Farbe direkt im Bild anklicken.
        </p>

        <p class="color-tool-hint">
            Strg + Klick: Farbe hinzufügen<br>
            Alt + Klick: Farbe entfernen
        </p>

        <button id="colorSelectionClear"
                class="image-tool-button"
                type="button">
            Farbauswahl leeren
        </button>

        <hr>

        <h3>Freistelleinstellungen</h3>

        <div class="color-slider-label">
            <label for="colorTolerance">Farbtoleranz</label>
            <span id="colorToleranceValue">0 %</span>
        </div>

        <input id="colorTolerance" type="range"
               min="0" max="100" value="0">

        <div class="color-slider-label">
            <label for="colorStrength">Transparenzstärke</label>
            <span id="colorStrengthValue">100 %</span>
        </div>

        <input id="colorStrength" type="range"
               min="0" max="100" value="100">

        <div class="color-slider-label">
            <label for="colorSoftness">Kantenweichheit</label>
            <span id="colorSoftnessValue">0 px</span>
        </div>

        <input id="colorSoftness" type="range"
               min="0" max="30" step="1" value="0">

        <label class="color-area-option">
            <input id="colorAllAreas" type="checkbox">
            Alle passenden Farbflächen
        </label>

        <p id="colorPreviewInfo"></p>

        <hr>

        <h3>Ergebnis der Freistellung</h3>

        <div class="color-result-options">

            <label>
                <input type="radio"
                       name="colorResult"
                       value="transparent" checked>
                Nur transparent machen
            </label>

            <label>
                <input type="radio"
                       name="colorResult"
                       value="separate">
                Je Fläche einen Fotoplatzhalter
            </label>

            <label>
                <input type="radio"
                       name="colorResult"
                       value="combined">
                Alle Flächen als einen Fotoplatzhalter
            </label>

        </div>

        <p id="colorResultHint"
           class="color-tool-hint"></p>

        <hr>

        <button id="colorSelectionApply"
                class="image-tool-button"
                type="button" disabled>
            Übernehmen
        </button>

        <button id="colorSelectionCancel"
                class="image-tool-button"
                type="button">
            Abbrechen (Esc)
        </button>
    `;

    $("propertiesPanel").appendChild(panel);

    function restoreOriginalElement() {

        if (!source || !originalElement || !previewActive)
            return;

        source.setElement(originalElement, {
            width: source.width,
            height: source.height
        });

        source.dirty = true;
        previewActive = false;

        canvas.requestRenderAll();
    }

    function resultMode() {

        return panel.querySelector(
            'input[name="colorResult"]:checked'
        ).value;
    }

    function syncResultMode() {

        const photoMode = resultMode() !== "transparent";

        $("colorStrength").disabled = photoMode;

        if (photoMode) {
            $("colorStrength").value = 100;
        }

        $("colorResultHint").textContent = photoMode
            ? "Die ausgewählten Flächen werden zu violetten Fotoplatzhaltern."
            : "";

        schedulePreview();
    }

    panel.querySelectorAll(
        'input[name="colorResult"]'
    ).forEach(input => {
        input.onchange = syncResultMode;
    });

    function updatePreview() {

        if (!source || !originalPixels || applying)
            return;

        clearTimeout(previewTimer);

        currentMask = null;

        const tolerance = Number($("colorTolerance").value);
        const strength = Number($("colorStrength").value);

        $("colorToleranceValue").textContent =
            tolerance + " %";

        $("colorStrengthValue").textContent =
            strength + " %";

        if (!selectedColors.length || strength === 0) {

            restoreOriginalElement();

            $("colorSelectionApply").disabled = true;
            $("colorPreviewInfo").textContent = "";

            return;
        }

        try {

            const mask = ColorMask.create(
                originalPixels,
                selectedColors,
                tolerance,
                $("colorAllAreas").checked
            );

            const softness =
                Number($("colorSoftness").value);

            const softenedMask = ColorMask.soften(
                mask,
                originalPixels.width,
                originalPixels.height,
                softness
            );

            // Maske auf den sichtbaren Bildausschnitt begrenzen.
            if (resultMode() !== "transparent") {

                const x0 = Math.max(
                    0, Math.ceil(source.cropX || 0)
                );

                const y0 = Math.max(
                    0, Math.ceil(source.cropY || 0)
                );

                const x1 = Math.min(
                    originalPixels.width,
                    Math.floor((source.cropX || 0) + source.width)
                );

                const y1 = Math.min(
                    originalPixels.height,
                    Math.floor((source.cropY || 0) + source.height)
                );

                for (let y = 0; y < originalPixels.height; y++) {

                    const row = y * originalPixels.width;

                    if (y < y0 || y >= y1) {

                        softenedMask.fill(
                            0, row, row + originalPixels.width
                        );

                    } else {

                        softenedMask.fill(0, row, row + x0);

                        softenedMask.fill(
                            0, row + x1,
                            row + originalPixels.width
                        );
                    }
                }
            }

            currentMask = softenedMask;

            const result = ColorMask.apply(
                originalPixels, softenedMask, strength
            );

            let affected = 0;

            for (let i = 0; i < mask.length; i++) {
                if (mask[i]) affected++;
            }

            previewCanvas.getContext("2d")
                .putImageData(result, 0, 0);

            source.setElement(previewCanvas, {
                width: source.width,
                height: source.height
            });

            source.dirty = true;
            previewActive = true;

            canvas.requestRenderAll();

            $("colorSelectionApply").disabled =
                affected === 0;

            $("colorPreviewInfo").textContent =
                (affected / mask.length * 100)
                    .toFixed(2) +
                " % der Bildfläche ausgewählt";

        } catch (error) {

            restoreOriginalElement();

            $("colorSelectionApply").disabled = true;

            status("Freistellung: " + error.message);
            console.error(error);
        }
    }

    function schedulePreview() {

        clearTimeout(previewTimer);

        $("colorSelectionApply").disabled = true;

        $("colorToleranceValue").textContent =
            $("colorTolerance").value + " %";

        $("colorStrengthValue").textContent =
            $("colorStrength").value + " %";

        $("colorSoftnessValue").textContent =
            $("colorSoftness").value + " px";

        previewTimer = setTimeout(updatePreview, 100);
    }

    $("colorTolerance").oninput = schedulePreview;
    $("colorStrength").oninput = schedulePreview;
    $("colorSoftness").oninput = schedulePreview;
    $("colorAllAreas").onchange = schedulePreview;

    function renderSelectedColors() {

        const rows = $("colorSelectionRows");

        rows.replaceChildren();

        $("colorCount").textContent =
            selectedColors.length;

        $("colorSelectionClear").disabled =
            !selectedColors.length;

        $("colorSelectionHint").hidden =
            selectedColors.length > 0;

        for (const color of selectedColors) {

            const row = document.createElement("tr");

            const sampleCell = row.insertCell();
            const sample = document.createElement("div");

            sample.className = "color-table-sample";
            sample.style.backgroundColor = color.hex;

            sampleCell.appendChild(sample);

            row.insertCell().textContent = color.hex;

            row.insertCell().textContent =
                color.r + ", " + color.g + ", " + color.b;

            const removeCell = row.insertCell();
            const remove = document.createElement("button");

            remove.type = "button";
            remove.className = "color-table-remove";
            remove.textContent = "×";
            remove.title = "Farbe entfernen";

            remove.onclick = () => {

                selectedColors = selectedColors.filter(
                    item => item.hex !== color.hex
                );

                renderSelectedColors();
            };

            removeCell.appendChild(remove);
            rows.appendChild(row);
        }

        schedulePreview();
    }

    $("colorSelectionClear").onclick = () => {
        selectedColors = [];
        renderSelectedColors();
    };

    const surface = canvas.upperCanvasEl;

    let previousCursor = "";

    function closeSelection() {

        if (!source || applying) return;

        clearTimeout(previewTimer);

        restoreOriginalElement();

        const previousSource = source;

        originalElement = null;
        originalPixels = null;
        previewCanvas = null;
        currentMask = null;

        storageBusy = false;

        source = null;
        pixels = null;
        selectedColors = [];

        if (previousSource === canvas.backgroundImage) {

            backgroundSelected = true;

        } else if (
            canvas.getObjects().includes(previousSource) &&
            previousSource.visible &&
            !previousSource.designerLocked
        ) {

            backgroundSelected = false;
            canvas.setActiveObject(previousSource);
        }

        panel.hidden = true;

        surface.style.cursor = previousCursor;

        updateProperties();
        updateLayers();
        updateAlignmentButtons();
        syncImageTools();
        canvas.requestRenderAll();

        status("Farbpipette beendet.");
    }

    $("colorSelectionCancel").onclick = closeSelection;

    $("colorSelectionApply").onclick = async () => {

        if (!source || !previewActive || applying)
            return;

        applying = true;

        $("colorSelectionApply").disabled = true;
        $("colorSelectionCancel").disabled = true;

        clearTimeout(previewTimer);

        try {

            const mode = resultMode();

            if (mode !== "transparent") {

                if (!currentMask) {
                    throw new Error("Keine gueltige Farbmaske.");
                }

                const regions = ColorMask.components(
                    currentMask,
                    originalPixels.width,
                    originalPixels.height,
                    mode === "combined"
                );

                const target = source;

                const photos = await FreeformPhoto.prepare(
                    target, regions
                );

                applying = false;

                // Originalgrafik wiederherstellen.
                closeSelection();

                storageBusy = true;

                try {

                    FreeformPhoto.insert(target, photos);

                } finally {

                    storageBusy = false;
                }

                recordHistory();
                scheduleAutoSave();

                status(
                    photos.length +
                    " Freiform-Fotoplatzhalter erstellt."
                );

                return;
            }

            const data = previewCanvas.toDataURL("image/png");

            const image = new Image();

            image.src = data;

            await image.decode();

            restoreOriginalElement();

            source.setElement(image, {
                width: source.width,
                height: source.height
            });

            source.dirty = true;
            source.setCoords();

            previewActive = false;

            applying = false;

            closeSelection();

            recordHistory();
            scheduleAutoSave();

            status("Freistellung übernommen.");

        } catch (error) {

            applying = false;

            status("Freistellung: " + error.message);

            console.error(error);

        } finally {

            $("colorSelectionCancel").disabled = false;

            if (source) schedulePreview();
        }
    };

    window.openColorSelection = function (obj) {

        if (!obj || source ||
            historyBusy || storageBusy ||
            exportBusy || backgroundBusy ||
            overlayImportBusy || projectBusy() ||
            document.querySelector("dialog[open]")) return;

        try {

            const element = obj.getElement();

            const width =
                element.naturalWidth || element.width;

            const height =
                element.naturalHeight || element.height;

            if (!width || !height ||
                width * height > 64000000) {

                throw new Error(
                    "Ungueltige Bildabmessungen."
                );
            }

            pixels = document.createElement("canvas");
            pixels.width = width;
            pixels.height = height;

            pixels.getContext("2d", {
                willReadFrequently: true
            }).drawImage(element, 0, 0);

            closeInterfaceMenus();

            canvas.discardActiveObject();
            canvas.requestRenderAll();

            // Ausstehende Speicherung des Originals abschliessen.
            recordHistory();
            autoSave();

            originalElement = element;

            originalPixels = pixels.getContext("2d")
                .getImageData(0, 0, width, height);

            previewCanvas = document.createElement("canvas");
            previewCanvas.width = width;
            previewCanvas.height = height;

            previewActive = false;

            // Keine Speicherung temporaerer Bildvorschauen.
            storageBusy = true;

            source = obj;

            panel.querySelector(
                'input[name="colorResult"][value="transparent"]'
            ).checked = true;

            $("colorStrength").disabled = false;
            $("colorResultHint").textContent = "";

            currentMask = null;

            $("colorTolerance").value = 0;
            $("colorStrength").value = 100;
            $("colorSoftness").value = 0;
            $("colorSoftnessValue").textContent = "0 px";
            $("colorAllAreas").checked = false;
            $("colorPreviewInfo").textContent = "";

            previousCursor = surface.style.cursor;
            surface.style.cursor = pipetteCursor;

            $("objectProperties").hidden = true;
            $("backgroundProperties").hidden = true;

            panel.hidden = false;

            $("colorSourceName").textContent =
                obj.designerBackgroundName ||
                obj.designerName || "Bild";

            selectedColors = [];
            renderSelectedColors();
            syncImageTools();

            status(
                "Farbpipette aktiv - Farbe anklicken."
            );

        } catch (error) {

            pixels = null;

            console.error(error);
            status("Farbpipette: " + error.message);
        }
    };

    function sampleColor(event) {

        const point = canvas.getScenePoint(event);

        const inverse = fabric.util.invertTransform(
            source.calcTransformMatrix()
        );

        const local = fabric.util.transformPoint(
            point, inverse
        );

        const x = Math.floor(
            local.x + source.width / 2 +
            (source.cropX || 0)
        );

        const y = Math.floor(
            local.y + source.height / 2 +
            (source.cropY || 0)
        );

        if (
            x < 0 || y < 0 ||
            x >= pixels.width ||
            y >= pixels.height ||
            local.x < -source.width / 2 ||
            local.x >= source.width / 2 ||
            local.y < -source.height / 2 ||
            local.y >= source.height / 2
        ) {

            status("Bitte innerhalb des Bildes klicken.");
            return;
        }

        const [r, g, b, a] =
            pixels.getContext("2d")
                .getImageData(x, y, 1, 1).data;

        const hex = "#" + [r, g, b]
            .map(v => v.toString(16).padStart(2, "0"))
            .join("").toUpperCase();

        if (a === 0) {
            status("Dieser Bildpixel ist bereits transparent.");
            return;
        }

        if (event.altKey) {

            selectedColors = selectedColors.filter(
                color => color.hex !== hex
            );

        } else {

            if (!event.ctrlKey && !event.metaKey) {
                selectedColors = [];
            }

            const existing = selectedColors.find(
                color => color.hex === hex
            );

            if (existing) {

                if (!existing.seeds.some(
                    seed => seed.x === x && seed.y === y
                )) {
                    existing.seeds.push({x, y});
                }

            } else {

                selectedColors.push({
                    r, g, b, a, hex, x, y,
                    seeds: [{x, y}]
                });
            }
        }

        renderSelectedColors();

        status("Farbe ausgewaehlt: " + hex);
    }

    // Mausereignisse vor Fabric abfangen.

    for (const name of [
        "pointerdown", "pointerup", "pointermove",
        "mousedown", "mouseup", "mousemove",
        "click", "dblclick", "contextmenu",
        "touchstart", "touchmove", "touchend"
    ]) {

        surface.addEventListener(name, event => {

            if (!source) return;

            event.preventDefault();
            event.stopImmediatePropagation();

            surface.style.cursor = pipetteCursor;

            if (!applying &&
                name === "pointerdown" &&
                event.button === 0) {

                try {
                    sampleColor(event);
                } catch (error) {
                    status("Farbpipette: " + error.message);
                }
            }

        }, {capture: true, passive: false});
    }

    // Andere Bearbeitungsaktionen im Pipettenmodus
    // verhindern. Zoom bleibt verwendbar.

    document.addEventListener("pointerdown", event => {

        if (!source) return;

        if (
            surface === event.target ||
            panel.contains(event.target) ||
            $("zoom").contains(event.target) ||
            event.target.closest(".workspace")
        ) return;

        event.preventDefault();
        event.stopImmediatePropagation();

    }, true);

    document.addEventListener("click", event => {

        if (!source) return;

        if (
            panel.contains(event.target) ||
            $("zoom").contains(event.target) ||
            event.target === surface
        ) return;

        event.preventDefault();
        event.stopImmediatePropagation();

    }, true);

    document.addEventListener("keydown", event => {

        if (!source) return;

        if (event.key === "Escape") {

            event.preventDefault();
            event.stopImmediatePropagation();

            closeSelection();
            return;
        }

        if (panel.contains(event.target) ||
            event.target === $("zoom")) {

            event.stopImmediatePropagation();
            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

    }, true);

    const originalUpdateProperties = updateProperties;

    updateProperties = function (...args) {

        const result =
            originalUpdateProperties.apply(this, args);

        if (source) {

            $("objectProperties").hidden = true;
            $("backgroundProperties").hidden = true;

            panel.hidden = false;
        }

        syncImageTools();

        return result;
    };

    syncImageTools();

    console.log("Arbeitsflaechen-Farbpipette bereit.");

})();
