"use strict";

const FreeformDrawing = (() => {

    const G = FreeformGeometry;

    let active = false;

    let softEdgeSettings =
        FreeformSoftEdgeMask.getSettings();
    let drawing = false;
    let applying = false;
    let points = [];
    let cursor = null;
    let previousSelection = [];
    let previousBackground = false;
    let sidebarWasHidden = false;

    const DRAW_HISTORY_LIMIT = 51;

    let drawHistory = [];
    let drawIndex = -1;

    let drawSmoothBase = null;
    let drawSmoothPreview = null;
    let drawSmoothTimer = null;

    const drawSmoothCache = new Map();

    let drawSimplifyBase = null;
    let drawSimplifyPreview = null;
    let drawSimplifyTimer = null;
    let drawSimplifyPending = false;
    let drawSimplifyReady = false;
    let drawSimplifySequence = 0;

    const drawSimplifyCache = new Map();

    const panel = document.createElement("div");

    panel.id = "freeformDrawingPanel";
    panel.hidden = true;

    panel.innerHTML = `
        <h3>Freiform zeichnen</h3>

        <div id="freeformDrawingContent">

        <label>Zeichenmodus</label>

        <select id="freeformDrawingMode">
            <option value="freehand">Freihand</option>
            <option value="polygon">Punkt für Punkt</option>
        </select>

        <label>Kurvenglättung:
            <span id="freeformSmoothValue">50 %</span>
        </label>

        <input id="freeformSmooth"
               type="range"
               min="0" max="100" value="50">


        <div class="freeform-actions">
            <button id="freeformDrawSmoothOpen"
                    type="button">Kontur glätten …</button>
        </div>

        <div id="freeformDrawSmoothTools" hidden>

            <strong>Konturglättung</strong>

            <label>
                Stärke:
                <span id="freeformDrawSmoothValue">50 %</span>
            </label>

            <input id="freeformDrawSmoothStrength"
                   type="range"
                   min="0" max="100" value="50">

            <label class="freeform-check">
                <input id="freeformDrawSmoothPreserve"
                       type="checkbox" checked>
                Konturgröße erhalten
            </label>

            <p id="freeformDrawSmoothInfo"></p>

            <div class="freeform-actions">
                <button id="freeformDrawSmoothReset"
                        type="button">0 %</button>

                <button id="freeformDrawSmoothCancel"
                        type="button">Verwerfen</button>
            </div>

            <div class="freeform-actions">
                <button id="freeformDrawSmoothApply"
                        class="primary"
                        type="button">Glättung anwenden</button>
            </div>

        </div>


        <div class="freeform-actions">
            <button id="freeformDrawSimplifyOpen"
                    type="button">Kontur vereinfachen …</button>
        </div>

        <div id="freeformDrawSimplifyTools" hidden>

            <strong>Konturvereinfachung</strong>

            <label for="freeformDrawSimplifyStrength">
                Stärke:
                <span id="freeformDrawSimplifyValue">50 %</span>
            </label>

            <input id="freeformDrawSimplifyStrength"
                   type="range"
                   min="0" max="100" value="50">

            <div id="freeformDrawSimplifyStats">

                <div>
                    <span>Ursprüngliche Punkte</span>
                    <strong id="freeformDrawSimplifyOriginal">–</strong>
                </div>

                <div>
                    <span>Verbleibende Punkte</span>
                    <strong id="freeformDrawSimplifyRemaining">–</strong>
                </div>

            </div>

            <p id="freeformDrawSimplifyReduction"></p>

            <progress id="freeformDrawSimplifyProgress"
                      max="100" value="0"></progress>

            <p id="freeformDrawSimplifyInfo"
               role="status"></p>

            <div class="freeform-actions">
                <button id="freeformDrawSimplifyReset"
                        type="button">0 %</button>

                <button id="freeformDrawSimplifyCancel"
                        type="button">Verwerfen</button>
            </div>

            <div class="freeform-actions">
                <button id="freeformDrawSimplifyApply"
                        class="primary"
                        type="button"
                        disabled>Vereinfachung anwenden</button>
            </div>

        </div>

        
        <div class="freeform-actions">
            <button id="freeformDrawOffsetOpen"
                    type="button"
                    disabled>Kontur erweitern / verkleinern …</button>
        </div>

        <div id="freeformDrawOffsetTools"
             class="freeform-offset-tools"
             hidden>

            <strong>Kontur erweitern / verkleinern</strong>

            <div class="freeform-offset-distance">
                <input id="freeformDrawOffsetDistance" aria-label="Konturabstand in Pixeln"
                       type="number"
                       min="-8000"
                       max="8000"
                       step="1"
                       value="0">
                <span>px</span>
            </div>

            <input id="freeformDrawOffsetSlider" aria-label="Konturabstand"
                   type="range"
                   min="-100"
                   max="100"
                   step="1"
                   value="0">

            <div class="freeform-offset-scale">
                <span>−100 px</span>
                <span>0</span>
                <span>+100 px</span>
            </div>

            <label for="freeformDrawOffsetJoin">Eckentyp</label>

            <select id="freeformDrawOffsetJoin">
                <option value="round">Abgerundet</option>
                <option value="miter">Eckig</option>
            </select>

            <div class="freeform-offset-stats">

                <div>
                    <span>Ursprüngliche Punkte</span>
                    <strong id="freeformDrawOffsetOriginal">–</strong>
                </div>

                <div>
                    <span>Neue Punkte</span>
                    <strong id="freeformDrawOffsetRemaining">–</strong>
                </div>

            </div>

            <p id="freeformDrawOffsetInfo"
               class="freeform-offset-info"
               role="status"></p>

            <div class="freeform-actions">
                <button id="freeformDrawOffsetApply"
                        class="primary"
                        type="button"
                        disabled>Konturänderung anwenden</button>
            </div>

        </div>

        ${FreeformSoftEdgeTools.markup("freeformDrawSoftEdge")}

        <p id="freeformDrawingInfo"></p>

        <div class="freeform-actions">
            <button id="freeformDrawUndo"
                    type="button"
                    title="Strg+Z">↶ Undo</button>

            <button id="freeformDrawRedo"
                    type="button"
                    title="Strg+Y">↷ Redo</button>
        </div>

        <p id="freeformDrawHistoryInfo"></p>

        <div class="freeform-actions">
            <button id="freeformUndoPoint"
                    type="button">Punkt zurück</button>

            <button id="freeformClear"
                    type="button">Neu zeichnen</button>
        </div>

        <details id="freeformDrawingHelp">

            <summary>Bedienungshinweise</summary>

            <small>
                Freihand: Kontur mit gedrückter Maustaste zeichnen.<br>
                Punkt für Punkt: Ankerpunkte einzeln setzen.<br>
                Enter: Freiform erstellen<br>
                Esc: Abbrechen<br>
                Backspace: Letzter Punkt<br>
                Strg+Z: Rückgängig<br>
                Strg+Y: Wiederholen
            </small>

        </details>

        </div>

        <div id="freeformDrawingFooter">

            <div class="freeform-actions">
                <button id="freeformCancel"
                        type="button">Abbrechen</button>
                <button id="freeformApply"
                        class="primary"
                        type="button">Freiform erstellen</button>
            </div>

        </div>
    `;

    document.querySelector(".sidebar").appendChild(panel);

    const overlay = document.createElement("canvas");

    overlay.id = "freeformDrawingCanvas";
    overlay.hidden = true;

    document.body.appendChild(overlay);

    const ctx = overlay.getContext("2d");

    const drawOffset = FreeformOffsetTools.create(
        "freeformDrawOffset",
        {
            canOpen: () => {

                if (
                    !active ||
                    drawing ||
                    applying ||
                    drawSmoothBase ||
                    drawSimplifyBase ||
                    drawSoftEdge.isActive()
                ) return false;

                try {

                    drawingGeometry();
                    return true;

                } catch {

                    return false;
                }
            },

            getGeometry: drawingGeometry,

            onOpen: () => {

                cursor = null;
                status("Konturabstand einstellen.");
            },

            onCancel: () => {

                status("Konturänderung verworfen.");
            },

            onError: error => {

                status(error.message);
            },

            onApply: geometry => {

                G.validateGeometry(geometry);

                recordDrawHistory();

                points = geometry.points.map(p => ({
                    x: p.x,
                    y: p.y
                }));

                $("freeformSmooth").value =
                    Math.round(
                        geometry.smoothing * 100
                    );

                cursor = null;

                recordDrawHistory();

                status("Konturänderung angewendet.");
            },

            render
        }
    );

    const drawSoftEdge = FreeformSoftEdgeTools.create(
        "freeformDrawSoftEdge",
        {
            canOpen: () => {

                if (
                    !active ||
                    drawing ||
                    applying ||
                    drawSmoothBase ||
                    drawSimplifyBase ||
                    drawOffset.isActive()
                ) return false;

                try {

                    drawingGeometry();

                    return true;

                } catch {

                    return false;
                }
            },

            getBase: () => {

                clearSoftCache();

                return {

                    mask: G.createMask(
                        contour(), smoothing()
                    ),

                    matrix: [1, 0, 0, 1, 0, 0]
                };
            },

            getSettings: () => softEdgeSettings,

            onOpen: () => {
                cursor = null;
            },

            onError: error => {
                status(error.message);
            },

            onApply: (settings, preview) => {

                recordDrawHistory();

                softEdgeSettings =
                    FreeformSoftEdgeMask.getSettings(
                        settings
                    );

                clearSoftCache();

                if (softEdgeSettings.width > 0) {

                    softCacheKey = JSON.stringify([
                        contour(),
                        smoothing(),
                        softEdgeSettings,
                        [1, 0, 0, 1, 0, 0]
                    ]);

                    softCacheMask = preview;
                }

                cursor = null;

                recordDrawHistory();
            },

            render
        }
    );


    function mode() {
        return $("freeformDrawingMode").value;
    }

    function smoothing() {
        return Number($("freeformSmooth").value) / 100;
    }

    function scenePoint(event) {

        const r = overlay.getBoundingClientRect();

        const p = new fabric.Point(
            (event.clientX - r.left) *
                canvas.getWidth() / r.width,

            (event.clientY - r.top) *
                canvas.getHeight() / r.height
        );

        const result = fabric.util.transformPoint(
            p,
            fabric.util.invertTransform(
                canvas.viewportTransform
            )
        );

        return {
            x: Math.max(0, Math.min(
                Number($("width").value), result.x
            )),
            y: Math.max(0, Math.min(
                Number($("height").value), result.y
            ))
        };
    }

    function screenPoint(p) {

        return fabric.util.transformPoint(
            new fabric.Point(p.x, p.y),
            canvas.viewportTransform
        );
    }

    function contour() {

        return points.map(p => ({
            x: p.x,
            y: p.y
        }));
    }


    function drawSnapshot() {

        return JSON.stringify({
            points,
            mode: mode(),
            smoothing: smoothing(),
            softEdge: softEdgeSettings
        });
    }

    function recordDrawHistory() {

        const snapshot = drawSnapshot();

        if (
            drawIndex >= 0 &&
            drawHistory[drawIndex] === snapshot
        ) return;

        drawHistory.splice(drawIndex + 1);

        drawHistory.push(snapshot);

        if (drawHistory.length > DRAW_HISTORY_LIMIT) {
            drawHistory.shift();
        }

        drawIndex = drawHistory.length - 1;
    }

    function moveDrawHistory(direction) {

        if (!active || drawing || applying || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        recordDrawHistory();

        const target = drawIndex + direction;

        if (
            target < 0 ||
            target >= drawHistory.length
        ) return;

        const snapshot =
            JSON.parse(drawHistory[target]);

        drawIndex = target;

        points = snapshot.points.map(G.copyPoint);

        softEdgeSettings =
            FreeformSoftEdgeMask.getSettings(
                snapshot.softEdge
            );

        $("freeformDrawingMode").value =
            snapshot.mode;

        $("freeformSmooth").value =
            Math.round(snapshot.smoothing * 100);

        cursor = null;

        render();

        status(
            direction < 0
                ? "Zeichnung rückgängig gemacht"
                : "Zeichnung wiederhergestellt"
        );
    }

    function updateDrawHistoryTools() {

        const busy = drawing || applying;

        $("freeformDrawUndo").disabled =
            busy || drawIndex <= 0;

        $("freeformDrawRedo").disabled =
            busy ||
            drawIndex >= drawHistory.length - 1;

        $("freeformDrawHistoryInfo").textContent =
            Math.max(0, drawIndex) + " zurück | " +
            Math.max(
                0,
                drawHistory.length - drawIndex - 1
            ) + " vor";
    }


    function drawingGeometry() {

        return G.upgradeGeometry({
            version: 1,
            smoothing: smoothing(),
            points: contour()
        });
    }

    function displayContour() {

        const offsetPreview =
            drawOffset.getPreview();

        if (offsetPreview) {

            return offsetPreview.points;
        }

        return drawSimplifyPreview
            ? drawSimplifyPreview.points
            : drawSmoothPreview
                ? drawSmoothPreview.points
                : contour();
    }


    // Lokales Undo/Redo innerhalb einer Vorschau.

    const previewUndoStrength = {
        Smooth: null,
        Simplify: null
    };

    function handlePreviewHistory(event, kind) {

        if (!event.ctrlKey && !event.metaKey) {
            return false;
        }

        const key = event.key.toLowerCase();

        if (key !== "z" && key !== "y") {
            return false;
        }

        event.preventDefault();

        if (event.repeat) return true;

        const redo =
            key === "y" ||
            (key === "z" && event.shiftKey);

        const slider =
            $("freeformDraw" + kind + "Strength");

        const current = Number(slider.value);

        if (redo) {

            if (
                current !== 0 ||
                previewUndoStrength[kind] === null
            ) return true;

            slider.value =
                previewUndoStrength[kind];

            previewUndoStrength[kind] = null;

        } else {

            if (current === 0) return true;

            previewUndoStrength[kind] = current;

            slider.value = 0;
        }

        if (kind === "Smooth") {

            calculateDrawSmooth();

        } else {

            scheduleDrawSimplify(0);
        }

        return true;
    }

    function clearDrawSmooth() {

        previewUndoStrength.Smooth = null;

        clearTimeout(drawSmoothTimer);

        drawSmoothTimer = null;
        drawSmoothBase = null;
        drawSmoothPreview = null;

        drawSmoothCache.clear();

        $("freeformDrawSmoothTools").hidden = true;
    }

    function updateDrawSmoothTools(valid) {

        const opened = !!drawSmoothBase;

        $("freeformDrawSmoothOpen").disabled =
            !valid || drawing || applying || opened;

        if (!opened) return;

        for (const id of [
            "freeformDrawingMode",
            "freeformSmooth",
            "freeformDrawUndo",
            "freeformDrawRedo",
            "freeformUndoPoint",
            "freeformClear",
            "freeformApply"
        ]) {
            $(id).disabled = true;
        }

        $("freeformDrawSmoothApply").disabled =
            !drawSmoothPreview ||
            drawSmoothTimer !== null ||
            Number($("freeformDrawSmoothStrength").value) === 0;
    }

    function calculateDrawSmooth() {

        clearTimeout(drawSmoothTimer);
        drawSmoothTimer = null;

        if (!active || !drawSmoothBase) return;

        const strength =
            Number($("freeformDrawSmoothStrength").value) / 100;

        const preserveSize =
            $("freeformDrawSmoothPreserve").checked;

        $("freeformDrawSmoothValue").textContent =
            Math.round(strength * 100) + " %";

        const key = JSON.stringify([
            strength, preserveSize
        ]);

        try {

            let result = drawSmoothCache.get(key);

            if (!result) {

                result = G.smoothContour(
                    drawSmoothBase,
                    strength,
                    {
                        protectManual: false,
                        respectProtection: true,
                        preserveSize
                    }
                );

                if (drawSmoothCache.size >= 24) {

                    drawSmoothCache.delete(
                        drawSmoothCache.keys().next().value
                    );
                }

                drawSmoothCache.set(key, result);
            }

            drawSmoothPreview = result;

            $("freeformDrawSmoothInfo").textContent =
                result.points.length +
                " Konturpunkte | Vorschau bereit";

        } catch (error) {

            drawSmoothPreview = null;

            $("freeformDrawSmoothInfo").textContent =
                error.message;
        }

        render();
    }

    function scheduleDrawSmooth() {

        if (!active || !drawSmoothBase) return;

        clearTimeout(drawSmoothTimer);

        $("freeformDrawSmoothValue").textContent =
            $("freeformDrawSmoothStrength").value + " %";

        $("freeformDrawSmoothApply").disabled = true;

        drawSmoothTimer = setTimeout(
            calculateDrawSmooth, 40
        );
    }

    function openDrawSmooth() {

        previewUndoStrength.Smooth = null;

        if (
            !active ||
            drawing ||
            applying ||
            drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()
        ) return;

        try {

            drawSmoothBase = drawingGeometry();

        } catch (error) {

            status(error.message);
            return;
        }

        cursor = null;

        drawSmoothCache.clear();

        $("freeformDrawSmoothStrength").value = 50;
        $("freeformDrawSmoothPreserve").checked = true;
        $("freeformDrawSmoothTools").hidden = false;

        calculateDrawSmooth();
    }

    function cancelDrawSmooth() {

        if (!drawSmoothBase) return;

        clearDrawSmooth();

        render();

        status("Konturglättung verworfen");
    }

    function applyDrawSmooth() {

        if (
            !active ||
            !drawSmoothBase ||
            !drawSmoothPreview ||
            drawSmoothTimer !== null ||
            Number($("freeformDrawSmoothStrength").value) === 0
        ) return;

        const next = drawSmoothPreview.points.map(p => ({
            x: p.x,
            y: p.y
        }));

        recordDrawHistory();

        clearDrawSmooth();

        points = next;

        recordDrawHistory();

        render();

        status("Konturglättung übernommen");
    }


    function clearDrawSimplify() {

        previewUndoStrength.Simplify = null;

        drawSimplifySequence++;

        clearTimeout(drawSimplifyTimer);
        drawSimplifyTimer = null;

        if (drawSimplifyBase) {
            FreeformSimplification.cancel();
        }

        drawSimplifyBase = null;
        drawSimplifyPreview = null;
        drawSimplifyPending = false;
        drawSimplifyReady = false;

        drawSimplifyCache.clear();

        $("freeformDrawSimplifyTools").hidden = true;
    }

    function updateDrawSimplifyTools(valid) {

        const opened = !!drawSimplifyBase;

        $("freeformDrawSimplifyOpen").disabled =
            !valid ||
            drawing ||
            applying ||
            !!drawSmoothBase ||
            opened;

        if (!opened) return;

        $("freeformDrawSmoothOpen").disabled = true;

        for (const id of [
            "freeformDrawingMode",
            "freeformSmooth",
            "freeformDrawUndo",
            "freeformDrawRedo",
            "freeformUndoPoint",
            "freeformClear",
            "freeformApply"
        ]) {
            $(id).disabled = true;
        }

        $("freeformDrawSimplifyApply").disabled =
            !drawSimplifyReady ||
            !drawSimplifyPreview ||
            drawSimplifyPending ||
            drawSimplifyTimer !== null ||
            Number($("freeformDrawSimplifyStrength").value) === 0 ||
            drawSimplifyPreview.points.length ===
                drawSimplifyBase.points.length;
    }

    function showDrawSimplifyResult(result) {

        const original = drawSimplifyBase.points.length;
        const remaining = result.geometry.points.length;
        const removed = original - remaining;

        const reduction =
            original > 0 ? removed / original * 100 : 0;

        drawSimplifyPreview = result.geometry;
        drawSimplifyReady = true;

        $("freeformDrawSimplifyOriginal").textContent =
            original;

        $("freeformDrawSimplifyRemaining").textContent =
            remaining;

        $("freeformDrawSimplifyReduction").textContent =
            "Reduktion: " +
            reduction.toFixed(1).replace(".", ",") +
            " % | " + removed + " Punkte entfernt";

        $("freeformDrawSimplifyProgress").value =
            reduction;

        $("freeformDrawSimplifyInfo").textContent =
            removed > 0
                ? "Vorschau bereit"
                : "Keine Punkte entfernt";
    }

    async function calculateDrawSimplify() {

        clearTimeout(drawSimplifyTimer);
        drawSimplifyTimer = null;

        if (!active || !drawSimplifyBase) return;

        const sequence = ++drawSimplifySequence;
        const base = drawSimplifyBase;

        const strength =
            Number($("freeformDrawSimplifyStrength").value) / 100;

        drawSimplifyPending = true;
        drawSimplifyReady = false;

        $("freeformDrawSimplifyValue").textContent =
            Math.round(strength * 100) + " %";

        $("freeformDrawSimplifyInfo").textContent =
            "Kontur wird berechnet …";

        updateDrawSimplifyTools(true);

        try {

            let result = drawSimplifyCache.get(strength);

            if (!result) {

                if (strength === 0) {

                    result = {
                        geometry: G.upgradeGeometry(base)
                    };

                } else {

                    result = await FreeformSimplification.simplify(
                        base,
                        strength,
                        {
                            respectProtection: true,
                            preserveManual: true
                        }
                    );
                }
            }

            if (
                !active ||
                drawSimplifyBase !== base ||
                sequence !== drawSimplifySequence
            ) return;

            G.validateGeometry(result.geometry);

            if (drawSimplifyCache.size >= 24) {

                drawSimplifyCache.delete(
                    drawSimplifyCache.keys().next().value
                );
            }

            drawSimplifyCache.set(strength, result);

            showDrawSimplifyResult(result);

        } catch (error) {

            if (
                drawSimplifyBase !== base ||
                sequence !== drawSimplifySequence
            ) return;

            drawSimplifyReady = false;

            $("freeformDrawSimplifyInfo").textContent =
                error.name === "AbortError"
                    ? "Berechnung abgebrochen"
                    : error.message;

        } finally {

            if (
                active &&
                drawSimplifyBase === base &&
                sequence === drawSimplifySequence
            ) {

                drawSimplifyPending = false;

                render();
            }
        }
    }

    function scheduleDrawSimplify(delay = 100) {

        if (!active || !drawSimplifyBase) return;

        drawSimplifySequence++;

        clearTimeout(drawSimplifyTimer);

        if (FreeformSimplification.isBusy()) {
            FreeformSimplification.cancel();
        }

        drawSimplifyPending = true;
        drawSimplifyReady = false;

        $("freeformDrawSimplifyValue").textContent =
            $("freeformDrawSimplifyStrength").value + " %";

        $("freeformDrawSimplifyInfo").textContent =
            "Vorschau wird aktualisiert …";

        drawSimplifyTimer = setTimeout(
            calculateDrawSimplify,
            delay
        );

        updateDrawSimplifyTools(true);
    }

    function openDrawSimplify() {

        previewUndoStrength.Simplify = null;

        if (
            !active ||
            drawing ||
            applying ||
            drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()
        ) return;

        try {

            drawSimplifyBase = drawingGeometry();

        } catch (error) {

            status(error.message);
            return;
        }

        cursor = null;

        drawSimplifyPreview = drawSimplifyBase;
        drawSimplifyReady = false;
        drawSimplifyPending = false;

        drawSimplifyCache.clear();

        $("freeformDrawSimplifyStrength").value = 50;

        $("freeformDrawSimplifyOriginal").textContent =
            drawSimplifyBase.points.length;

        $("freeformDrawSimplifyRemaining").textContent =
            drawSimplifyBase.points.length;

        $("freeformDrawSimplifyReduction").textContent =
            "Reduktion: 0 %";

        $("freeformDrawSimplifyProgress").value = 0;

        $("freeformDrawSimplifyTools").hidden = false;

        scheduleDrawSimplify(0);

        render();
    }

    function cancelDrawSimplify() {

        if (!drawSimplifyBase) return;

        clearDrawSimplify();

        render();

        status("Konturvereinfachung verworfen");
    }

    function applyDrawSimplify() {

        if (
            !active ||
            !drawSimplifyBase ||
            !drawSimplifyPreview ||
            !drawSimplifyReady ||
            drawSimplifyPending ||
            drawSimplifyTimer !== null ||
            Number($("freeformDrawSimplifyStrength").value) === 0 ||
            drawSimplifyPreview.points.length ===
                drawSimplifyBase.points.length
        ) return;

        const next = drawSimplifyPreview.points.map(p => ({
            x: p.x,
            y: p.y
        }));

        const removed =
            drawSimplifyBase.points.length - next.length;

        recordDrawHistory();

        clearDrawSimplify();

        points = next;

        recordDrawHistory();

        render();

        status(
            "Konturvereinfachung übernommen | " +
            removed + " Punkte entfernt"
        );
    }

    function syncOverlay() {

        if (!active) return;

        const r = canvas.upperCanvasEl
            .getBoundingClientRect();

        const dpr = window.devicePixelRatio || 1;

        overlay.style.left = r.left + "px";
        overlay.style.top = r.top + "px";
        overlay.style.width = r.width + "px";
        overlay.style.height = r.height + "px";

        // Zeichenebene auf sichtbaren Arbeitsbereich begrenzen.
        const workspace =
            document.querySelector(".workspace");

        const bounds =
            workspace.getBoundingClientRect();

        const left =
            bounds.left + workspace.clientLeft;

        const top =
            bounds.top + workspace.clientTop;

        const right =
            left + workspace.clientWidth;

        const bottom =
            top + workspace.clientHeight;

        const clipTop =
            Math.max(0, top - r.top);

        const clipRight =
            Math.max(0, r.right - right);

        const clipBottom =
            Math.max(0, r.bottom - bottom);

        const clipLeft =
            Math.max(0, left - r.left);

        overlay.style.clipPath =
            `inset(${clipTop}px ${clipRight}px ` +
            `${clipBottom}px ${clipLeft}px)`;

        const w = Math.max(1, Math.round(r.width * dpr));
        const h = Math.max(1, Math.round(r.height * dpr));

        if (overlay.width !== w) overlay.width = w;
        if (overlay.height !== h) overlay.height = h;

        ctx.setTransform(
            w / canvas.getWidth(), 0,
            0, h / canvas.getHeight(), 0, 0
        );
    }

    function renderOffsetOriginal() {

        const base = drawOffset.getBase();

        if (!base) return;

        ctx.save();

        try {

            ctx.beginPath();

            for (const [command, ...args] of
                G.commands(
                    base.points,
                    base.smoothing
                )) {

                const coords = [];

                for (
                    let i = 0;
                    i < args.length;
                    i += 2
                ) {

                    const p = screenPoint({
                        x: args[i],
                        y: args[i + 1]
                    });

                    coords.push(p.x, p.y);
                }

                switch (command) {

                    case "M":
                        ctx.moveTo(...coords);
                        break;

                    case "L":
                        ctx.lineTo(...coords);
                        break;

                    case "C":
                        ctx.bezierCurveTo(...coords);
                        break;

                    case "Z":
                        ctx.closePath();
                        break;
                }
            }

            ctx.setLineDash([6, 4]);

            ctx.lineWidth = 3;
            ctx.strokeStyle = "#333333";
            ctx.stroke();

            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#ffffff";
            ctx.stroke();

        } finally {

            ctx.restore();
        }
    }

    let softCacheKey = null;
    let softCacheMask = null;
    let softCacheTimer = null;
    let softCachePending = false;
    let softCacheSequence = 0;


    function clearSoftCache() {

        softCacheSequence++;

        if (softCacheTimer !== null) {

            clearTimeout(softCacheTimer);
            softCacheTimer = null;
        }

        if (softCachePending) {

            FreeformSoftEdgeClient.cancel();
        }

        softCachePending = false;
        softCacheKey = null;
        softCacheMask = null;
    }


    function getSoftCache(
        displayPoints,
        displaySmoothing
    ) {

        if (
            !active ||
            drawing ||
            applying ||
            drawSoftEdge.isActive() ||
            softEdgeSettings.width === 0
        ) {

            clearSoftCache();

            return null;
        }

        const key = JSON.stringify([
            displayPoints,
            displaySmoothing,
            softEdgeSettings,
            [1, 0, 0, 1, 0, 0]
        ]);

        if (key === softCacheKey) {

            return softCacheMask;
        }

        clearSoftCache();

        softCacheKey = key;

        const sequence = softCacheSequence;

        const geometry =
            displayPoints.map(G.copyPoint);

        const settings = {
            ...softEdgeSettings
        };

        const transform = [1, 0, 0, 1, 0, 0];

        softCacheTimer = setTimeout(async () => {

            softCacheTimer = null;

            if (
                !active ||
                applying ||
                drawSoftEdge.isActive() ||
                sequence !== softCacheSequence
            ) return;

            softCachePending = true;

            try {

                const mask = G.createMask(
                    geometry,
                    displaySmoothing
                );

                const result =
                    await FreeformSoftEdgeMask.create(
                        mask,
                        settings,
                        transform
                    );

                if (
                    sequence !== softCacheSequence ||
                    !active
                ) return;

                softCacheMask = result;

            } catch (error) {

                if (
                    sequence !== softCacheSequence
                ) return;

                if (error.name !== "AbortError") {

                    console.error(error);
                    status(error.message);
                }

            } finally {

                if (
                    sequence === softCacheSequence
                ) {

                    softCachePending = false;

                    if (active) render();
                }
            }

        }, 150);

        return null;
    }


    function renderSoftEdgePreview(mask) {

        if (!mask) return false;

        ctx.save();

        try {

            const m = canvas.viewportTransform;

            ctx.transform(
                m[0], m[1],
                m[2], m[3],
                m[4], m[5]
            );

            ctx.globalAlpha = 0.40;

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";

            ctx.drawImage(
                mask.canvas,
                mask.x,
                mask.y
            );

            return true;

        } finally {

            ctx.restore();
        }
    }


    function render() {

        if (!active) return;

        syncOverlay();

        ctx.clearRect(
            0, 0,
            canvas.getWidth(),
            canvas.getHeight()
        );

        const previewActive =
            !!drawSmoothBase ||
            !!drawSimplifyBase ||
            drawOffset.isActive() ||
            drawSoftEdge.isActive();

        const offsetPreview =
            drawOffset.getPreview();

        const displaySmoothing =
            offsetPreview
                ? offsetPreview.smoothing
                : smoothing();

        const shape = displayContour();
        const display = shape.map(screenPoint);

        let valid = false;
        let closedPath = false;

        try {

            G.validateGeometry({
                version: 1,
                smoothing: smoothing(),
                points: contour()
            });

            valid = true;

        } catch {}

        if (display.length) {

            ctx.strokeStyle = "#7945ad";
            ctx.fillStyle = "rgba(155,105,207,0.40)";
            ctx.lineWidth = 2;

            if (display.length >= 3) {

                try {

                    G.validateGeometry({
                        version: 1,
                        smoothing: displaySmoothing,
                        points: shape.map(p => ({
                            x: p.x,
                            y: p.y
                        }))
                    });

                    // Kurven im Szenenkoordinatensystem
                    // berechnen und anschliessend transformieren.

                    const commands =
                        G.commands(shape, displaySmoothing);

                    ctx.beginPath();

                    for (const [command, ...args] of commands) {

                        const coords = [];

                        for (let i = 0; i < args.length; i += 2) {

                            const p = screenPoint({
                                x: args[i],
                                y: args[i + 1]
                            });

                            coords.push(p.x, p.y);
                        }

                        switch (command) {

                            case "M":
                                ctx.moveTo(...coords);
                                break;

                            case "L":
                                ctx.lineTo(...coords);
                                break;

                            case "C":
                                ctx.bezierCurveTo(...coords);
                                break;

                            case "Z":
                                ctx.closePath();
                                break;
                        }
                    }

                    const softPreview =
                        drawSoftEdge.isActive()
                            ? drawSoftEdge.getPreview()
                            : getSoftCache(
                                shape,
                                displaySmoothing
                            );

                    if (!renderSoftEdgePreview(softPreview)) {

                        ctx.fill();
                        ctx.stroke();
                    }

                    closedPath = true;

                } catch {
                    // Noch keine gueltige Flaeche.
                }
            }

            // Gerader Linienzug nur als Ersatzdarstellung.

            if (!closedPath) {

                ctx.beginPath();

                ctx.moveTo(
                    display[0].x,
                    display[0].y
                );

                for (let i = 1; i < display.length; i++) {

                    ctx.lineTo(
                        display[i].x,
                        display[i].y
                    );
                }

                ctx.stroke();
            }

            // Ankerpunkte nach Abschluss der Zeichnung.

            if (
                !drawing &&
                !drawOffset.isActive() &&
                !drawSoftEdge.isActive()
            ) {

                ctx.fillStyle = "#ffffff";
                ctx.strokeStyle = "#7945ad";
                ctx.lineWidth = 1.5;

                const size =
                    display.length > 500 ? 4 : 7;

                for (const p of display) {

                    ctx.fillRect(
                        p.x - size / 2,
                        p.y - size / 2,
                        size,
                        size
                    );

                    ctx.strokeRect(
                        p.x - size / 2,
                        p.y - size / 2,
                        size,
                        size
                    );
                }
            }

            // Hilfslinie nur beim Polygonzeichnen.

            if (
                mode() === "polygon" &&
                cursor &&
                !previewActive
            ) {

                const last = display[display.length - 1];
                const next = screenPoint(cursor);

                ctx.beginPath();
                ctx.setLineDash([5, 4]);

                ctx.moveTo(last.x, last.y);
                ctx.lineTo(next.x, next.y);

                ctx.stroke();
                ctx.setLineDash([]);
            }
        }

        if (!closedPath) {

            clearSoftCache();
        }

        if (drawOffset.isActive()) {

            renderOffsetOriginal();
        }

        $("freeformApply").disabled =
            !valid || drawing || applying;

        $("freeformUndoPoint").disabled =
            !points.length || drawing || applying;

        $("freeformClear").disabled =
            !points.length || drawing || applying;

        $("freeformDrawingInfo").hidden =
            drawOffset.isActive() ||
            drawSoftEdge.isActive();
        $("freeformDrawingInfo").textContent =
            shape.length + " Konturpunkte";

        $("freeformSmoothValue").textContent =
            $("freeformSmooth").value + " %";

        $("freeformDrawingMode").disabled =
            drawing || applying;

        $("freeformSmooth").disabled =
            drawing || applying;

        $("freeformCancel").disabled = applying;

        updateDrawHistoryTools();
        updateDrawSmoothTools(valid);
        updateDrawSimplifyTools(valid);

        drawOffset.update();
        drawSoftEdge.update();

        if (drawSoftEdge.isActive()) {

            $("freeformDrawOffsetOpen").disabled =
                true;
        }

        if (
            drawOffset.isActive() ||
            drawSoftEdge.isActive()
        ) {

            for (const id of [
                "freeformDrawingMode",
                "freeformSmooth",
                "freeformDrawUndo",
                "freeformDrawRedo",
                "freeformUndoPoint",
                "freeformClear",
                "freeformApply",
                "freeformDrawSmoothOpen",
                "freeformDrawSimplifyOpen"
            ]) {

                $(id).disabled = true;
            }
        }
    }

    function open() {

        if (active || storageBusy || historyBusy ||
            exportBusy || overlayImportBusy ||
            document.querySelector("dialog[open]")) {
            return;
        }

        if (canvas.getObjects().length >= 500) {
            alert("Maximale Objektanzahl erreicht.");
            return;
        }

        recordHistory();

        previousSelection = canvas.getActiveObjects();
        previousBackground = backgroundSelected;

        canvas.discardActiveObject();
        backgroundSelected = false;

        clearGuides();
        updateProperties();
        updateLayers();

        canvas.requestRenderAll();

        active = true;
        storageBusy = true;

        softEdgeSettings =
            FreeformSoftEdgeMask.getSettings();

        points = [];
        cursor = null;
        drawing = false;

        sidebarWasHidden =
            document.body.classList.contains("sidebar-hidden");

        document.body.classList.remove("sidebar-hidden");

        document.body.classList.add(
            "freeform-drawing",
            "freeform-drawing-sidebar"
        );

        panel.hidden = false;
        overlay.hidden = false;

        $("freeformDrawingContent").scrollTop = 0;
        $("freeformDrawingHelp").open = false;

        syncSidebarCollapse();

        $("drawFreeform").setAttribute(
            "aria-pressed", "true"
        );

        drawHistory = [];
        drawIndex = -1;

        recordDrawHistory();

        render();
        status("Freiform zeichnen");
    }

    function close(restore = true) {

        clearSoftCache();

        drawSoftEdge.clear();

        drawOffset.clear();

        clearDrawSimplify();
        clearDrawSmooth();

        active = false;
        drawing = false;
        cursor = null;
        points = [];

        drawHistory = [];
        drawIndex = -1;

        panel.hidden = true;
        overlay.hidden = true;

        document.body.classList.remove(
            "freeform-drawing",
            "freeform-drawing-sidebar"
        );

        document.body.classList.toggle(
            "sidebar-hidden",
            sidebarWasHidden
        );

        syncSidebarCollapse();

        $("drawFreeform").setAttribute(
            "aria-pressed", "false"
        );

        storageBusy = false;

        if (restore) {

            backgroundSelected = previousBackground;

            restoreSelection(
                previousSelection.filter(
                    obj => canvas.getObjects().includes(obj)
                )
            );
        }

        updateProperties();
        updateLayers();
        updateAlignmentButtons();

        canvas.requestRenderAll();
    }

    function appendPoint(p) {

        if (points.length >= G.MAX_POINTS) return;

        if (!points.length ||
            G.distance(points[points.length - 1], p) >= 1) {

            points.push(p);
        }
    }

    overlay.addEventListener("pointerdown", event => {

        if (!active || applying || drawing ||
            drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive() || event.button !== 0) {
            return;
        }

        event.preventDefault();

        const p = scenePoint(event);

        recordDrawHistory();

        if (mode() === "freehand") {

            points = [];
            drawing = true;

            overlay.setPointerCapture(event.pointerId);
        }

        appendPoint(p);

        if (!drawing) {
            recordDrawHistory();
        }

        render();
    });

    overlay.addEventListener("pointermove", event => {

        if (!active || applying || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        if (!drawing && mode() === "freehand") return;

        cursor = scenePoint(event);

        if (drawing && mode() === "freehand") {
            appendPoint(cursor);
        }

        render();
    });

    function finishStroke() {

        if (!drawing) return;

        drawing = false;
        points = G.clean(points);

        recordDrawHistory();

        render();
    }

    overlay.addEventListener("pointerup", finishStroke);
    overlay.addEventListener("pointercancel", finishStroke);
    overlay.addEventListener("lostpointercapture", finishStroke);

    overlay.addEventListener("contextmenu", event => {
        event.preventDefault();
    });

    function clear() {

        if (!active || drawing || applying || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        recordDrawHistory();

        points = [];
        cursor = null;

        softEdgeSettings =
            FreeformSoftEdgeMask.getSettings();

        clearSoftCache();

        recordDrawHistory();

        render();
    }

    function undoPoint() {

        if (!active || drawing || applying || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        if (!points.length) return;

        recordDrawHistory();

        points.pop();

        recordDrawHistory();

        render();
    }

    async function apply() {

        if (!active || applying || drawing || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        applying = true;
        render();

        try {

            const shape = contour();

            const smooth = smoothing();

            G.validateGeometry({
                version: 1,
                smoothing: smooth,
                points: shape
            });

            clearSoftCache();

            const originalMask =
                G.createMask(shape, smooth);

            const result =
                await FreeformSoftEdgeMask.create(
                    originalMask,
                    softEdgeSettings
                );

            const {
                x,
                y,
                width,
                height,
                points: localPoints,
                canvas: mask
            } = result;

            const obj = await fabric.FabricImage.fromURL(
                mask.toDataURL("image/png")
            );

            obj.set({

                originX: "center",
                originY: "center",

                left: x + width / 2,
                top: y + height / 2,

                strokeWidth: 0,

                lockScalingFlip: true,

                designerType: "photo",
                designerShape: "freeform",
                designerDetectedShape: "freeform",
                designerFrameMode: "manual",
                designerLocked: false,
                designerId: newDesignerId(),
                designerName: "Freiform " + (++photoCounter),

                designerFreeformSoftEdge: {
                    ...softEdgeSettings
                },

                designerFreeformGeometry: G.upgradeGeometry({
                    version: 1,
                    points: localPoints,
                    smoothing: smooth
                })
            });

            close(false);

            canvas.add(obj);

            applyLayerState(obj);

            obj.setCoords();

            canvas.setActiveObject(obj);

            updateProperties();
            updateLayers();
            updateAlignmentButtons();

            canvas.requestRenderAll();

            recordHistory();
            scheduleAutoSave();

            status("Freiform erstellt");

        } catch (error) {

            console.error(error);
            alert(error.message);

        } finally {

            applying = false;

            if (active) render();
        }
    }



    $("freeformDrawSimplifyOpen").onclick =
        openDrawSimplify;

    $("freeformDrawSimplifyStrength").addEventListener(
        "input",
        () => {
            previewUndoStrength.Simplify = null;
        }
    );

    $("freeformDrawSimplifyStrength").oninput =
        () => scheduleDrawSimplify();

    $("freeformDrawSimplifyStrength").onchange =
        () => scheduleDrawSimplify(0);

    $("freeformDrawSimplifyReset").onclick = () => {

        previewUndoStrength.Simplify = null;

        $("freeformDrawSimplifyStrength").value = 0;

        scheduleDrawSimplify(0);
    };

    $("freeformDrawSimplifyCancel").onclick =
        cancelDrawSimplify;

    $("freeformDrawSimplifyApply").onclick =
        applyDrawSimplify;

    $("freeformDrawSmoothOpen").onclick =
        openDrawSmooth;

    $("freeformDrawSmoothStrength").addEventListener(
        "input",
        () => {
            previewUndoStrength.Smooth = null;
        }
    );

    $("freeformDrawSmoothStrength").oninput =
        scheduleDrawSmooth;

    $("freeformDrawSmoothStrength").onchange =
        calculateDrawSmooth;

    $("freeformDrawSmoothPreserve").onchange =
        calculateDrawSmooth;

    $("freeformDrawSmoothReset").onclick = () => {

        previewUndoStrength.Smooth = null;

        $("freeformDrawSmoothStrength").value = 0;

        calculateDrawSmooth();
    };

    $("freeformDrawSmoothCancel").onclick =
        cancelDrawSmooth;

    $("freeformDrawSmoothApply").onclick =
        applyDrawSmooth;

    $("drawFreeform").onclick = open;

    $("freeformDrawingMode").onchange = () => {

        if (!active || drawing || applying || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        $("freeformSmooth").value =
            mode() === "polygon" ? "0" : "50";

        points = [];
        cursor = null;

        softEdgeSettings =
            FreeformSoftEdgeMask.getSettings();

        clearSoftCache();

        recordDrawHistory();

        render();
    };

    $("freeformSmooth").oninput = render;

    $("freeformSmooth").onchange = () => {

        if (!active || drawing || applying || drawSmoothBase || drawSimplifyBase || drawOffset.isActive() || drawSoftEdge.isActive()) return;

        recordDrawHistory();

        render();
    };

    $("freeformDrawUndo").onclick =
        () => moveDrawHistory(-1);

    $("freeformDrawRedo").onclick =
        () => moveDrawHistory(1);
    $("freeformClear").onclick = clear;
    $("freeformUndoPoint").onclick = undoPoint;
    $("freeformApply").onclick = apply;

    $("freeformCancel").onclick = () => {

        if (drawSoftEdge.isActive()) {
            drawSoftEdge.cancel();
            return;
        }

        if (drawOffset.isActive()) {
            drawOffset.cancel();
            return;
        }

        if (applying) return;

        close();
        status("Freiformzeichnung abgebrochen");
    };

    // Normale Designer-Tastenkombinationen waehrend
    // der Zeichnung unterdruecken.

    window.addEventListener("keydown", event => {

        if (!active) return;

        event.stopImmediatePropagation();

        if (applying) {
            event.preventDefault();
            return;
        }



        if (drawSoftEdge.isActive()) {

            if (drawSoftEdge.handleHistory(event)) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();
                drawSoftEdge.cancel();

            } else if (event.key === "Enter") {

                event.preventDefault();
                drawSoftEdge.apply();
            }

            return;
        }

        if (drawOffset.isActive()) {

            if (drawOffset.handleHistory(event)) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();
                drawOffset.cancel();

            } else if (event.key === "Enter") {

                event.preventDefault();
                drawOffset.apply();
            }

            return;
        }

        if (drawSimplifyBase) {

            if (handlePreviewHistory(event, "Simplify")) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();

                cancelDrawSimplify();

            } else if (event.key === "Enter") {

                event.preventDefault();

                applyDrawSimplify();

            } else if (
                event.ctrlKey ||
                event.metaKey ||
                event.key === "Delete" ||
                event.key === "Backspace"
            ) {

                event.preventDefault();
            }

            return;
        }

        if (drawSmoothBase) {

            if (handlePreviewHistory(event, "Smooth")) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();

                cancelDrawSmooth();

            } else if (event.key === "Enter") {

                event.preventDefault();

                applyDrawSmooth();

            } else if (
                event.ctrlKey ||
                event.metaKey ||
                event.key === "Delete" ||
                event.key === "Backspace"
            ) {

                event.preventDefault();
            }

            return;
        }

        const modifier =
            event.ctrlKey || event.metaKey;

        const key = event.key.toLowerCase();

        if (modifier && key === "z") {

            event.preventDefault();

            moveDrawHistory(
                event.shiftKey ? 1 : -1
            );

            return;
        }

        if (modifier && key === "y") {

            event.preventDefault();

            moveDrawHistory(1);

            return;
        }

        switch (event.key) {

            case "Escape":
                event.preventDefault();
                close();
                status("Freiformzeichnung abgebrochen");
                break;

            case "Enter":
                event.preventDefault();
                apply();
                break;

            case "Backspace":
                event.preventDefault();
                undoPoint();
                break;
        }

    }, true);

    // Andere Werkzeuge waehrend der Zeichnung sperren.

    window.addEventListener("click", event => {

        if (!active) return;

        if (panel.contains(event.target) ||
            overlay === event.target ||
            event.target.closest(".zoom-control") ||
            event.target.closest("#sidebarResizer")) {

            return;
        }

        event.preventDefault();
        event.stopImmediatePropagation();

    }, true);

    const workspaceObserver =
        new ResizeObserver(() => render());

    workspaceObserver.observe(
        document.querySelector(".workspace")
    );

    window.addEventListener("resize", render);

    document.addEventListener("scroll", render, true);

    canvas.on("after:render", () => {

        if (active) render();
    });

    return {
        isActive: () => active
    };

})();
