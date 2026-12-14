"use strict";

const FreeformEditing = (() => {

    const G = FreeformGeometry;

    let source = null;
    let sourceColor = "#9b69cf";
    let points = [];
    let matrix = null;
    let oldWidth = 0;
    let oldHeight = 0;
    let oldOpacity = 1;
    let selected = -1;
    let pointerId = null;
    let activeHandle = null;
    let applying = false;
    let sidebarWasHidden = false;

    let contourSmoothBase = null;
    let contourSmoothPreview = null;
    let contourSmoothTimer = null;

    const contourSmoothCache = new Map();

    const S = FreeformSimplification;

    let contourSimplifyBase = null;
    let contourSimplifyPreview = null;
    let contourSimplifyTimer = null;
    let contourSimplifyPending = false;
    let contourSimplifyReady = false;
    let contourSimplifySequence = 0;

    const contourSimplifyCache = new Map();

    const EDIT_HISTORY_LIMIT = 51;

    let editHistory = [];
    let editIndex = -1;

    const panel = document.createElement("div");

    panel.id = "freeformEditingPanel";
    panel.hidden = true;

    panel.innerHTML = `
        <h3>Kontur bearbeiten</h3>

        <div id="freeformEditingContent">

        <p id="freeformEditingName"></p>

        <label>Kurvenglättung:
            <span id="freeformEditSmoothValue"></span>
        </label>

        <input id="freeformEditSmooth"
               type="range"
               min="0" max="100">

        <div class="freeform-actions">
            <button id="freeformContourSmoothOpen"
                    type="button">Kontur glätten …</button>
        </div>

        <div id="freeformContourSmoothTools" hidden>

            <strong>Konturglättung</strong>

            <label for="freeformContourSmoothStrength">
                Stärke:
                <span id="freeformContourSmoothValue">50 %</span>
            </label>

            <input id="freeformContourSmoothStrength"
                   type="range"
                   min="0" max="100" value="50">

            <label class="freeform-check">
                <input id="freeformContourSmoothProtect"
                       type="checkbox" checked>
                Ankerpunktschutz beachten
            </label>

            <label class="freeform-check">
                <input id="freeformContourSmoothPreserve"
                       type="checkbox" checked>
                Konturgröße erhalten
            </label>

            <p id="freeformContourSmoothInfo"></p>

            <div class="freeform-actions">
                <button id="freeformContourSmoothReset"
                        type="button">0 %</button>

                <button id="freeformContourSmoothCancel"
                        type="button">Verwerfen</button>
            </div>

            <div class="freeform-actions">
                <button id="freeformContourSmoothApply"
                        class="primary"
                        type="button">Glättung anwenden</button>
            </div>

        </div>


        <div class="freeform-actions">
            <button id="freeformContourSimplifyOpen"
                    type="button">Kontur vereinfachen …</button>
        </div>

        <div id="freeformContourSimplifyTools" hidden>

            <strong>Konturvereinfachung</strong>

            <label for="freeformContourSimplifyStrength">
                Stärke:
                <span id="freeformContourSimplifyValue">50 %</span>
            </label>

            <input id="freeformContourSimplifyStrength"
                   type="range"
                   min="0" max="100" value="50">

            <label class="freeform-check">
                <input id="freeformContourSimplifyProtect"
                       type="checkbox" checked>
                Ankerpunktschutz beachten
            </label>

            <label class="freeform-check">
                <input id="freeformContourSimplifyManual"
                       type="checkbox" checked>
                Manuelle Bézier-Kurven erhalten
            </label>

            <div id="freeformContourSimplifyStats">

                <div>
                    <span>Ursprüngliche Punkte</span>
                    <strong id="freeformContourSimplifyOriginal">–</strong>
                </div>

                <div>
                    <span>Verbleibende Punkte</span>
                    <strong id="freeformContourSimplifyRemaining">–</strong>
                </div>

            </div>

            <p id="freeformContourSimplifyReduction"></p>

            <progress id="freeformContourSimplifyProgress"
                      max="100" value="0"></progress>

            <p id="freeformContourSimplifyInfo"
               role="status"></p>

            <div class="freeform-actions">
                <button id="freeformContourSimplifyReset"
                        type="button">0 %</button>

                <button id="freeformContourSimplifyCancel"
                        type="button">Verwerfen</button>
            </div>

            <div class="freeform-actions">
                <button id="freeformContourSimplifyApply"
                        class="primary"
                        type="button"
                        disabled>Vereinfachung anwenden</button>
            </div>

        </div>

        
        <div class="freeform-actions">
            <button id="freeformContourOffsetOpen"
                    type="button"
                    disabled>Kontur erweitern / verkleinern …</button>
        </div>

        <div id="freeformContourOffsetTools"
             class="freeform-offset-tools"
             hidden>

            <strong>Kontur erweitern / verkleinern</strong>

            <div class="freeform-offset-distance">
                <input id="freeformContourOffsetDistance" aria-label="Konturabstand in Pixeln"
                       type="number"
                       min="-8000"
                       max="8000"
                       step="1"
                       value="0">
                <span>px</span>
            </div>

            <input id="freeformContourOffsetSlider" aria-label="Konturabstand"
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

            <label for="freeformContourOffsetJoin">Eckentyp</label>

            <select id="freeformContourOffsetJoin">
                <option value="round">Abgerundet</option>
                <option value="miter">Eckig</option>
            </select>

            <div class="freeform-offset-stats">

                <div>
                    <span>Ursprüngliche Punkte</span>
                    <strong id="freeformContourOffsetOriginal">–</strong>
                </div>

                <div>
                    <span>Neue Punkte</span>
                    <strong id="freeformContourOffsetRemaining">–</strong>
                </div>

            </div>

            <p id="freeformContourOffsetInfo"
               class="freeform-offset-info"
               role="status"></p>

            <div class="freeform-actions">
                <button id="freeformContourOffsetApply"
                        class="primary"
                        type="button"
                        disabled>Konturänderung anwenden</button>
            </div>

        </div>

        ${FreeformSoftEdgeTools.markup("freeformEditSoftEdge")}

        <p id="freeformEditingInfo"></p>

        <details id="freeformProtectionTools">

            <summary>
                Ankerpunktschutz
                <span id="freeformProtectionInfo"></span>
            </summary>

            <div class="freeform-actions">
                <button id="freeformProtectAll"
                        type="button">Alle schützen</button>

                <button id="freeformProtectNone"
                        type="button">Alle freigeben</button>
            </div>

            <div class="freeform-actions">
                <button id="freeformProtectManual"
                        type="button">Manuelle Punkte schützen</button>
            </div>



            <small class="freeform-protection-help">
                Orange: geschützte Ankerpunkte.
                Manuelle Bearbeitung bleibt möglich.
            </small>

        </details>

        <div id="freeformPointTools" hidden>

            <strong>Ankerpunkt bearbeiten</strong>

            <label for="freeformPointMode">
                Ankerpunktmodus
            </label>

            <select id="freeformPointMode">
                <option value="auto">Automatisch</option>
                <option value="corner">Eckpunkt</option>
                <option value="smooth">Glatt</option>
                <option value="symmetric">Symmetrisch</option>
            </select>

            <div class="freeform-actions">
                <button id="freeformCreateHandles"
                        type="button">Griffe erzeugen</button>

                <button id="freeformResetHandles"
                        type="button">Griffe zurücksetzen</button>
            </div>

            <label class="freeform-check">
                <input id="freeformPointProtected"
                       type="checkbox">
                Ankerpunkt schützen
            </label>

            <p id="freeformHandleInfo"></p>

        </div>

        <div class="freeform-actions">
            <button id="freeformEditUndo"
                    type="button"
                    title="Strg+Z">↶ Undo</button>

            <button id="freeformEditRedo"
                    type="button"
                    title="Strg+Y">↷ Redo</button>
        </div>

        <div class="freeform-actions">
            <button id="freeformEditRemove"
                    type="button">Punkt entfernen</button>
        </div>

        <p id="freeformEditHistoryInfo"></p>

        <div class="freeform-actions">
            <button id="freeformEditReset"
                    type="button">Zurücksetzen</button>
        </div>



        <details id="freeformEditingHelp">
            <summary>Bedienungshinweise</summary>
            <small>
            Quadrat: Ankerpunkt verschieben<br>
            Kreis: Kontrollgriff verschieben<br>
            Doppelklick auf Kontur: Punkt hinzufügen<br>
            Entf: Punkt entfernen<br>
            Strg+Z / Strg+Y: Undo / Redo<br>
            Enter: Änderungen speichern<br>
            Esc: Abbrechen
            </small>
        </details>

        </div>

        <div id="freeformEditingFooter">
        <div class="freeform-actions">
            <button id="freeformEditCancel"
                    type="button">Abbrechen</button>

            <button id="freeformEditApply"
                    class="primary"
                    type="button">Änderungen speichern</button>
        </div>
        </div>
    `;

    document.querySelector(".sidebar").appendChild(panel);

    const overlay = document.createElement("canvas");

    overlay.id = "freeformEditingCanvas";
    overlay.hidden = true;

    document.body.appendChild(overlay);

    const ctx = overlay.getContext("2d");

    let offsetTransform = null;

    let softEdgeSettings =
        FreeformSoftEdgeMask.getSettings();

    const contourOffset = FreeformOffsetTools.create(
        "freeformContourOffset",
        {
            canOpen: () => !!(
                source &&
                !applying &&
                pointerId === null &&
                !contourSmoothBase &&
                !contourSimplifyBase &&
                !softEdge.isActive()
            ),

            getGeometry: () => {

                offsetTransform =
                    FreeformOffsetTransform.create(
                        matrix, oldWidth, oldHeight
                    );

                return {
                    version: 2,
                    smoothing: smoothing(),
                    points: points.map(G.copyPoint)
                };
            },

            toWorker: geometry =>
                offsetTransform.toWorker(geometry),

            fromWorker: geometry =>
                offsetTransform.fromWorker(geometry),

            validateResult: geometry =>
                offsetTransform.validateResult(geometry),

            onOpen: () => {
                selected = -1;
                status("Konturabstand einstellen.");
            },

            onCancel: () => {
                offsetTransform = null;
                status("Konturänderung verworfen.");
            },

            onError: error => {
                offsetTransform = null;
                status(error.message);
            },

            onApply: geometry => {

                G.validateGeometry(geometry);

                recordEdit();

                points = geometry.points.map(
                    G.copyPoint
                );

                $("freeformEditSmooth").value =
                    Math.round(
                        geometry.smoothing * 100
                    );

                selected = -1;

                recordEdit();

                offsetTransform = null;

                status("Konturänderung angewendet.");
            },

            render
        }
    );

    const softEdge = FreeformSoftEdgeTools.create(
        "freeformEditSoftEdge",
        {
            canOpen: () => {

                if (
                    !source ||
                    applying ||
                    pointerId !== null ||
                    contourSmoothBase ||
                    contourSimplifyBase ||
                    contourOffset.isActive()
                ) return false;

                try {

                    G.validateGeometry({
                        version: 2,
                        smoothing: smoothing(),
                        points
                    });

                    return true;

                } catch {

                    return false;
                }
            },

            getBase: () => {

                clearSoftCache();

                return {

                    mask: G.createMask(
                        points, smoothing(),
                        sourceColor
                    ),

                    matrix: matrix.slice()
                };
            },

            getSettings: () => softEdgeSettings,

            onOpen: () => {
                selected = -1;
            },

            onError: error => {
                status(error.message);
            },

            onApply: (settings, preview) => {

                recordEdit();

                softEdgeSettings =
                    FreeformSoftEdgeMask.getSettings(
                        settings
                    );

                clearSoftCache();

                if (softEdgeSettings.width > 0) {

                    softCacheKey = JSON.stringify([
                        points,
                        smoothing(),
                        softEdgeSettings,
                        matrix
                    ]);

                    softCacheMask = preview;
                }

                recordEdit();
            },

            render
        }
    );


    function isBasicShape(obj) {

        return !!(
            obj &&
            obj.designerType === "photo" &&
            ["rectangle", "circle", "ellipse"].includes(
                obj.designerShape
            ) &&
            Number.isFinite(obj.width) &&
            Number.isFinite(obj.height) &&
            obj.width > 0 &&
            obj.height > 0 &&
            !obj.rx && !obj.ry
        ) || !!(
            obj &&
            obj.designerType === "photo" &&
            ["circle", "ellipse"].includes(
                obj.designerShape
            ) &&
            Number.isFinite(obj.width) &&
            Number.isFinite(obj.height) &&
            obj.width > 0 &&
            obj.height > 0
        );
    }

    function getGeometry(obj) {

        if (!isBasicShape(obj)) {
            return obj.designerFreeformGeometry;
        }

        const w = obj.width;
        const h = obj.height;

        const point = (
            x, y,
            mode = "corner",
            ix = 0, iy = 0,
            ox = 0, oy = 0
        ) => ({
            x, y, mode,
            protected: false,
            handleIn: {x: ix, y: iy},
            handleOut: {x: ox, y: oy}
        });

        let points;

        if (obj.designerShape === "rectangle") {

            points = [
                point(0, 0),
                point(w, 0),
                point(w, h),
                point(0, h)
            ];

        } else {

            // Kubische Bezier-Approximation einer Ellipse.
            const k = 0.5522847498307936;

            const rx = w / 2;
            const ry = h / 2;

            points = [
                point(
                    rx, 0, "symmetric",
                    -rx * k, 0,
                     rx * k, 0
                ),
                point(
                    w, ry, "symmetric",
                    0, -ry * k,
                    0,  ry * k
                ),
                point(
                    rx, h, "symmetric",
                     rx * k, 0,
                    -rx * k, 0
                ),
                point(
                    0, ry, "symmetric",
                    0,  ry * k,
                    0, -ry * k
                )
            ];
        }

        return {
            version: 2,
            smoothing: 0,
            points
        };
    }

    function canEdit(obj) {

        return !!(
            obj &&
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false &&
            obj.designerType === "photo" &&
            (
                isBasicShape(obj) ||
                (
                    obj.designerShape === "freeform" &&
                    [1, 2].includes(
                        obj.designerFreeformGeometry?.version
                    ) &&
                    Array.isArray(
                        obj.designerFreeformGeometry.points
                    )
                )
            )
        );
    }

    function smoothing() {

        return Number(
            $("freeformEditSmooth").value
        ) / 100;
    }

    function screenMatrix() {

        return fabric.util.multiplyTransformMatrices(
            canvas.viewportTransform,
            matrix
        );
    }

    function screenPoint(p) {

        return fabric.util.transformPoint(
            new fabric.Point(
                p.x - oldWidth / 2,
                p.y - oldHeight / 2
            ),
            screenMatrix()
        );
    }

    function eventPoint(event) {

        const r = overlay.getBoundingClientRect();

        return new fabric.Point(
            (event.clientX - r.left) *
                canvas.getWidth() / r.width,

            (event.clientY - r.top) *
                canvas.getHeight() / r.height
        );
    }

    function localPoint(event) {

        const p = fabric.util.transformPoint(
            eventPoint(event),
            fabric.util.invertTransform(
                screenMatrix()
            )
        );

        return {
            x: p.x + oldWidth / 2,
            y: p.y + oldHeight / 2
        };
    }

    function syncOverlay() {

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

        const w = Math.max(
            1, Math.round(r.width * dpr)
        );

        const h = Math.max(
            1, Math.round(r.height * dpr)
        );

        if (overlay.width !== w) overlay.width = w;
        if (overlay.height !== h) overlay.height = h;

        ctx.setTransform(
            w / canvas.getWidth(), 0,
            0, h / canvas.getHeight(), 0, 0
        );
    }

    function visibleHandles() {

        if (selected < 0 || !points[selected]) {
            return [];
        }

        const p = points[selected];

        const handles = G.getHandles(
            points, selected, smoothing()
        );

        return ["handleIn", "handleOut"].map(key => {

            const vector = handles[key];

            return {
                key,
                vector,
                position: screenPoint({
                    x: p.x + vector.x,
                    y: p.y + vector.y
                })
            };

        }).filter(h =>
            G.distance(
                h.position, screenPoint(p)
            ) >= 12
        );
    }

    function renderHandles() {

        if (selected < 0 || !points[selected]) {
            return;
        }

        const anchor = screenPoint(points[selected]);
        const handles = visibleHandles();

        ctx.save();

        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#328ac5";
        ctx.setLineDash([4, 3]);

        for (const handle of handles) {

            ctx.beginPath();

            ctx.moveTo(anchor.x, anchor.y);

            ctx.lineTo(
                handle.position.x,
                handle.position.y
            );

            ctx.stroke();
        }

        ctx.setLineDash([]);

        for (const handle of handles) {

            const active =
                activeHandle === handle.key;

            ctx.beginPath();

            ctx.arc(
                handle.position.x,
                handle.position.y,
                active ? 6 : 5,
                0,
                Math.PI * 2
            );

            ctx.fillStyle = active
                ? "#328ac5"
                : "#ffffff";

            ctx.fill();
            ctx.stroke();
        }

        ctx.restore();
    }

    function updatePointTools() {

        const available =
            selected >= 0 && !!points[selected];

        $("freeformPointTools").hidden = !available;

        if (!available) return;

        const busy =
            applying || pointerId !== null;

        const p = points[selected];

        $("freeformPointMode").value =
            p.mode || "auto";

        $("freeformPointMode").disabled = busy;

        $("freeformPointProtected").checked =
            G.isPointProtected(p);

        $("freeformPointProtected").disabled =
            busy || !!contourSmoothBase || !!contourSimplifyBase;

        $("freeformCreateHandles").disabled = busy;

        $("freeformResetHandles").disabled =
            busy || p.mode === "auto";

        const handles = G.getHandles(
            points, selected, smoothing()
        );

        const lengthIn = Math.hypot(
            handles.handleIn.x,
            handles.handleIn.y
        );

        const lengthOut = Math.hypot(
            handles.handleOut.x,
            handles.handleOut.y
        );

        $("freeformHandleInfo").textContent =
            "Grifflänge: " +
            lengthIn.toFixed(1) + " / " +
            lengthOut.toFixed(1) + " px";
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
            $("freeformContour" + kind + "Strength");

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

            calculateContourSmooth();

        } else {

            scheduleContourSimplify(0);
        }

        return true;
    }

    function clearContourSmooth() {

        previewUndoStrength.Smooth = null;

        clearTimeout(contourSmoothTimer);

        contourSmoothTimer = null;
        contourSmoothBase = null;
        contourSmoothPreview = null;

        contourSmoothCache.clear();

        $("freeformContourSmoothTools").hidden = true;
    }

    function updateContourSmoothTools() {

        const active = !!contourSmoothBase;

        $("freeformContourSmoothOpen").disabled =
            active || applying || pointerId !== null;

        if (!active) return;

        $("freeformPointTools").hidden = true;

        for (const id of [
            "freeformEditSmooth",
            "freeformEditUndo",
            "freeformEditRedo",
            "freeformEditRemove",
            "freeformEditReset",
            "freeformEditApply"
        ]) {
            $(id).disabled = true;
        }

        $("freeformContourSmoothApply").disabled =
            !contourSmoothPreview ||
            contourSmoothTimer !== null ||
            Number($("freeformContourSmoothStrength").value) === 0;
    }

    function calculateContourSmooth() {

        clearTimeout(contourSmoothTimer);
        contourSmoothTimer = null;

        if (!source || !contourSmoothBase) return;

        const strength =
            Number($("freeformContourSmoothStrength").value) / 100;

        const respectProtection =
            $("freeformContourSmoothProtect").checked;

        const preserveSize =
            $("freeformContourSmoothPreserve").checked;

        $("freeformContourSmoothValue").textContent =
            Math.round(strength * 100) + " %";

        const key = JSON.stringify([
            strength, respectProtection, preserveSize
        ]);

        try {

            let result = contourSmoothCache.get(key);

            if (!result) {

                result = G.smoothContour(
                    contourSmoothBase,
                    strength,
                    {
                        protectManual: false,
                        respectProtection,
                        preserveSize
                    }
                );

                if (contourSmoothCache.size >= 24) {

                    contourSmoothCache.delete(
                        contourSmoothCache.keys().next().value
                    );
                }

                contourSmoothCache.set(key, result);
            }

            contourSmoothPreview = result;

            const protectedCount = respectProtection
                ? contourSmoothBase.points.filter(
                    G.isPointProtected
                ).length
                : 0;

            $("freeformContourSmoothInfo").textContent =
                result.points.length + " Punkte | " +
                protectedCount + " geschützt" +
                (preserveSize && protectedCount
                    ? " | Größenkorrektur aus"
                    : "");

        } catch (error) {

            contourSmoothPreview = null;

            $("freeformContourSmoothInfo").textContent =
                error.message;
        }

        render();
    }

    function scheduleContourSmooth() {

        if (!source || !contourSmoothBase) return;

        clearTimeout(contourSmoothTimer);

        $("freeformContourSmoothValue").textContent =
            $("freeformContourSmoothStrength").value + " %";

        $("freeformContourSmoothApply").disabled = true;

        contourSmoothTimer = setTimeout(
            calculateContourSmooth, 40
        );
    }

    function openContourSmooth() {

        previewUndoStrength.Smooth = null;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()
        ) return;

        try {

            contourSmoothBase = G.upgradeGeometry({
                version: 2,
                smoothing: smoothing(),
                points
            });

        } catch (error) {

            status(error.message);
            return;
        }

        selected = -1;

        contourSmoothCache.clear();

        $("freeformContourSmoothStrength").value = 50;
        $("freeformContourSmoothProtect").checked = true;
        $("freeformContourSmoothPreserve").checked = true;

        $("freeformContourSmoothTools").hidden = false;

        calculateContourSmooth();
    }

    function cancelContourSmooth() {

        if (!contourSmoothBase) return;

        clearContourSmooth();

        render();

        status("Konturglättung verworfen");
    }

    function applyContourSmooth() {

        if (!source || !contourSmoothBase) return;

        calculateContourSmooth();

        if (!contourSmoothPreview) return;

        const next =
            contourSmoothPreview.points.map(G.copyPoint);

        clearContourSmooth();

        if (commitPointChange(next)) {

            status("Konturglättung übernommen");
        }
    }


    function clearContourSimplify() {

        previewUndoStrength.Simplify = null;

        contourSimplifySequence++;

        clearTimeout(contourSimplifyTimer);
        contourSimplifyTimer = null;

        S.cancel();

        contourSimplifyBase = null;
        contourSimplifyPreview = null;
        contourSimplifyPending = false;
        contourSimplifyReady = false;

        contourSimplifyCache.clear();

        $("freeformContourSimplifyTools").hidden = true;
    }

    function updateContourSimplifyTools() {

        const active = !!contourSimplifyBase;

        $("freeformContourSimplifyOpen").disabled =
            active ||
            !!contourSmoothBase ||
            applying ||
            pointerId !== null;

        if (!active) return;

        $("freeformContourSmoothOpen").disabled = true;
        $("freeformPointTools").hidden = true;

        for (const id of [
            "freeformEditSmooth",
            "freeformEditUndo",
            "freeformEditRedo",
            "freeformEditRemove",
            "freeformEditReset",
            "freeformEditApply"
        ]) {
            $(id).disabled = true;
        }

        $("freeformContourSimplifyApply").disabled =
            !contourSimplifyReady ||
            !contourSimplifyPreview ||
            contourSimplifyPending ||
            contourSimplifyTimer !== null ||
            Number($("freeformContourSimplifyStrength").value) === 0 ||
            contourSimplifyPreview.points.length ===
                contourSimplifyBase.points.length;
    }

    function showContourSimplifyResult(result) {

        const original = contourSimplifyBase.points.length;
        const remaining = result.geometry.points.length;
        const removed = original - remaining;

        const reduction =
            original > 0 ? removed / original * 100 : 0;

        contourSimplifyPreview = result.geometry;
        contourSimplifyReady = true;

        $("freeformContourSimplifyOriginal").textContent =
            original;

        $("freeformContourSimplifyRemaining").textContent =
            remaining;

        $("freeformContourSimplifyReduction").textContent =
            "Reduktion: " +
            reduction.toFixed(1).replace(".", ",") +
            " % | " + removed + " Punkte entfernt";

        $("freeformContourSimplifyProgress").value =
            reduction;

        $("freeformContourSimplifyInfo").textContent =
            removed > 0
                ? "Vorschau bereit"
                : "Keine weitere Vereinfachung möglich";
    }

    async function calculateContourSimplify() {

        clearTimeout(contourSimplifyTimer);
        contourSimplifyTimer = null;

        if (!source || !contourSimplifyBase) return;

        const sequence = ++contourSimplifySequence;
        const base = contourSimplifyBase;

        const strength =
            Number($("freeformContourSimplifyStrength").value) / 100;

        const respectProtection =
            $("freeformContourSimplifyProtect").checked;

        const preserveManual =
            $("freeformContourSimplifyManual").checked;

        const key = JSON.stringify([
            strength,
            respectProtection,
            preserveManual
        ]);

        contourSimplifyPending = true;
        contourSimplifyReady = false;

        $("freeformContourSimplifyValue").textContent =
            Math.round(strength * 100) + " %";

        $("freeformContourSimplifyInfo").textContent =
            "Kontur wird berechnet …";

        updateContourSimplifyTools();

        try {

            let result = contourSimplifyCache.get(key);

            if (!result) {

                if (strength === 0) {

                    result = {
                        geometry: G.upgradeGeometry(base),
                        duration: 0
                    };

                } else {

                    result = await S.simplify(
                        base,
                        strength,
                        {
                            respectProtection,
                            preserveManual
                        }
                    );
                }
            }

            if (
                !source ||
                contourSimplifyBase !== base ||
                sequence !== contourSimplifySequence
            ) return;

            G.validateGeometry(result.geometry);

            if (contourSimplifyCache.size >= 24) {

                contourSimplifyCache.delete(
                    contourSimplifyCache.keys().next().value
                );
            }

            contourSimplifyCache.set(key, result);

            showContourSimplifyResult(result);

        } catch (error) {

            if (
                contourSimplifyBase !== base ||
                sequence !== contourSimplifySequence
            ) return;

            contourSimplifyReady = false;

            $("freeformContourSimplifyInfo").textContent =
                error.name === "AbortError"
                    ? "Berechnung abgebrochen"
                    : error.message;

        } finally {

            if (
                source &&
                contourSimplifyBase === base &&
                sequence === contourSimplifySequence
            ) {

                contourSimplifyPending = false;

                render();
            }
        }
    }

    function scheduleContourSimplify(delay = 100) {

        if (!source || !contourSimplifyBase) return;

        contourSimplifySequence++;

        clearTimeout(contourSimplifyTimer);

        if (S.isBusy()) {
            S.cancel();
        }

        contourSimplifyPending = true;
        contourSimplifyReady = false;

        $("freeformContourSimplifyValue").textContent =
            $("freeformContourSimplifyStrength").value + " %";

        $("freeformContourSimplifyInfo").textContent =
            "Vorschau wird aktualisiert …";

        contourSimplifyTimer = setTimeout(
            calculateContourSimplify,
            delay
        );

        updateContourSimplifyTools();
    }

    function openContourSimplify() {

        previewUndoStrength.Simplify = null;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()
        ) return;

        try {

            contourSimplifyBase = G.upgradeGeometry({
                version: 2,
                smoothing: smoothing(),
                points
            });

        } catch (error) {

            status(error.message);
            return;
        }

        selected = -1;

        contourSimplifyPreview = contourSimplifyBase;
        contourSimplifyReady = false;
        contourSimplifyPending = false;

        contourSimplifyCache.clear();

        $("freeformContourSimplifyStrength").value = 50;
        $("freeformContourSimplifyProtect").checked = true;
        $("freeformContourSimplifyManual").checked = true;

        $("freeformContourSimplifyOriginal").textContent =
            points.length;

        $("freeformContourSimplifyRemaining").textContent =
            points.length;

        $("freeformContourSimplifyReduction").textContent =
            "Reduktion: 0 %";

        $("freeformContourSimplifyProgress").value = 0;

        $("freeformContourSimplifyTools").hidden = false;

        scheduleContourSimplify(0);

        render();
    }

    function cancelContourSimplify() {

        if (!contourSimplifyBase) return;

        clearContourSimplify();

        render();

        status("Konturvereinfachung verworfen");
    }

    function applyContourSimplify() {

        if (
            !source ||
            !contourSimplifyBase ||
            !contourSimplifyPreview ||
            !contourSimplifyReady ||
            contourSimplifyPending ||
            contourSimplifyTimer !== null ||
            Number($("freeformContourSimplifyStrength").value) === 0 ||
            contourSimplifyPreview.points.length ===
                contourSimplifyBase.points.length
        ) return;

        const next =
            contourSimplifyPreview.points.map(G.copyPoint);

        const removed = points.length - next.length;

        clearContourSimplify();

        if (commitPointChange(next)) {

            status(
                "Konturvereinfachung übernommen | " +
                removed + " Punkte entfernt"
            );
        }
    }

    function traceOffsetPath(geometry) {

        ctx.beginPath();

        for (const [command, ...args] of
            G.commands(
                geometry.points,
                geometry.smoothing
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
    }

    function renderOffsetOriginal() {

        const base = contourOffset.getBase();

        if (!base) return;

        ctx.save();

        try {

            traceOffsetPath(base);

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
            !source ||
            applying ||
            softEdge.isActive() ||
            softEdgeSettings.width === 0
        ) {

            clearSoftCache();

            return null;
        }

        const key = JSON.stringify([
            displayPoints,
            displaySmoothing,
            softEdgeSettings,
            matrix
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

        const transform = matrix.slice();

        softCacheTimer = setTimeout(async () => {

            softCacheTimer = null;

            if (
                !source ||
                applying ||
                softEdge.isActive() ||
                sequence !== softCacheSequence
            ) return;

            softCachePending = true;

            try {

                const mask = G.createMask(
                    geometry,
                    displaySmoothing,
                    sourceColor
                );

                const result =
                    await FreeformSoftEdgeMask.create(
                        mask,
                        settings,
                        transform
                    );

                if (
                    sequence !== softCacheSequence ||
                    !source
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

                    if (source) render();
                }
            }

        }, 150);

        return null;
    }


    function renderSoftEdgePreview(mask) {

        if (!mask) return false;

        ctx.save();

        try {

            const m = screenMatrix();

            ctx.transform(
                m[0], m[1],
                m[2], m[3],
                m[4], m[5]
            );

            ctx.globalAlpha = 0.65;

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";

            ctx.drawImage(
                mask.canvas,
                mask.x - oldWidth / 2,
                mask.y - oldHeight / 2
            );

            return true;

        } finally {

            ctx.restore();
        }
    }


    function render() {

        if (!source) return;

        syncOverlay();

        ctx.clearRect(
            0, 0,
            canvas.getWidth(),
            canvas.getHeight()
        );

        const offsetPreview =
            contourOffset.getPreview();

        const displayPoints =
            offsetPreview
                ? offsetPreview.points
                : contourSimplifyPreview
                    ? contourSimplifyPreview.points
                    : contourSmoothPreview
                        ? contourSmoothPreview.points
                        : points;

        const displaySmoothing =
            offsetPreview
                ? offsetPreview.smoothing
                : smoothing();

        let valid = false;

        try {

            G.validateGeometry({
                version: 2,
                smoothing: displaySmoothing,
                points: displayPoints
            });

            const path = G.commands(
                displayPoints, displaySmoothing
            );

            ctx.beginPath();

            for (const [command, ...args] of path) {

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

            ctx.fillStyle = sourceColor + "a6";
            ctx.strokeStyle = "#7945ad";
            ctx.lineWidth = 2;

            const softPreview =
                softEdge.isActive()
                    ? softEdge.getPreview()
                    : getSoftCache(
                        displayPoints,
                        displaySmoothing
                    );

            if (!renderSoftEdgePreview(softPreview)) {

                ctx.fill();
                ctx.stroke();
            }

            valid = true;

        } catch {

            clearSoftCache();

            // Ungueltige Kontur kann weiter bearbeitet werden.
        }

        if (contourOffset.isActive()) {

            renderOffsetOriginal();
        }

        for (let i = 0; i < displayPoints.length; i++) {

            if (
                contourOffset.isActive() ||
                softEdge.isActive()
            ) break;

            const p = screenPoint(displayPoints[i]);

            const protectedPoint =
                G.isPointProtected(displayPoints[i]);

            ctx.fillStyle = protectedPoint
                ? "#ff9800"
                : i === selected
                    ? "#7945ad"
                    : "#ffffff";

            ctx.strokeStyle = i === selected
                ? "#ffffff"
                : protectedPoint
                    ? "#a65c00"
                    : "#7945ad";

            ctx.lineWidth = 1.5;

            const size = i === selected ? 10 : 8;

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

        if (
            !contourSmoothBase &&
            !contourSimplifyBase &&
            !contourOffset.isActive() &&
            !softEdge.isActive()
        ) {
            renderHandles();
        }

        updatePointTools();

        $("freeformEditingInfo").hidden =
            contourOffset.isActive() ||
            softEdge.isActive();
        $("freeformEditingInfo").textContent =
            points.length + " Konturpunkte" +
            (selected >= 0
                ? " | Punkt " + (selected + 1)
                : "") +
            (!valid ? " | Ungültige Kontur" : "");

        $("freeformEditSmoothValue").textContent =
            $("freeformEditSmooth").value + " %";

        $("freeformEditApply").disabled =
            !valid || applying || pointerId !== null;

        $("freeformEditReset").disabled =
            applying || pointerId !== null;

        $("freeformEditCancel").disabled = applying;
        $("freeformEditSmooth").disabled =
            applying || pointerId !== null;

        const busy = applying || pointerId !== null;

        $("freeformEditUndo").disabled =
            busy || editIndex <= 0;

        $("freeformEditRedo").disabled =
            busy || editIndex >= editHistory.length - 1;

        $("freeformEditRemove").disabled =
            busy || selected < 0 || points.length <= 3;

        $("freeformEditHistoryInfo").textContent =
            Math.max(0, editIndex) + " zurück | " +
            Math.max(
                0, editHistory.length - editIndex - 1
            ) + " vor";

        updateProtectionTools();
        updateContourSmoothTools();
        updateContourSimplifyTools();

        contourOffset.update();
        softEdge.update();

        if (
            contourSmoothBase ||
            contourSimplifyBase ||
            contourOffset.isActive()
        ) {

            $("freeformEditSoftEdgeOpen").disabled =
                true;
        }

        if (softEdge.isActive()) {

            $("freeformContourOffsetOpen").disabled =
                true;
        }

        if (
            contourOffset.isActive() ||
            softEdge.isActive()
        ) {

            $("freeformPointTools").hidden = true;

            for (const id of [
                "freeformEditSmooth",
                "freeformEditUndo",
                "freeformEditRedo",
                "freeformEditRemove",
                "freeformEditReset",
                "freeformEditApply",
                "freeformContourSmoothOpen",
                "freeformContourSimplifyOpen",
                "freeformPointProtected",
                "freeformPointMode",
                "freeformCreateHandles",
                "freeformResetHandles",
                "freeformProtectAll",
                "freeformProtectNone",
                "freeformProtectManual"
            ]) {

                $(id).disabled = true;
            }
        }
    }

    function commitPointChange(next) {

        try {

            G.validateGeometry({
                version: 2,
                smoothing: smoothing(),
                points: next
            });

        } catch (error) {

            status(error.message);
            render();

            return false;
        }

        recordEdit();

        points = next;

        recordEdit();
        render();

        return true;
    }

    function changePointProtection(enabled) {

        if (
            !source ||
            applying ||
            pointerId !== null ||
            contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive() ||
            selected < 0
        ) return;

        const next = G.setPointProtection(
            points, selected, enabled
        );

        if (commitPointChange(next)) {
            status(enabled
                ? "Ankerpunkt geschützt"
                : "Ankerpunkt freigegeben");
        }
    }

    function changeContourProtection(mode) {

        if (
            !source ||
            applying ||
            pointerId !== null ||
            contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()
        ) return;

        const next = mode === "manual"
            ? points.map(p => ({
                ...G.copyPoint(p),
                protected:
                    G.isPointProtected(p) ||
                    p.mode !== "auto"
            }))
            : G.setContourProtection(points, mode);

        if (commitPointChange(next)) {
            status("Ankerpunktschutz aktualisiert");
        }
    }

    function updateProtectionTools() {

        const count = points.filter(
            G.isPointProtected
        ).length;

        const busy =
            applying ||
            pointerId !== null ||
            !!contourSmoothBase ||
            !!contourSimplifyBase;

        $("freeformProtectAll").disabled =
            busy || count === points.length;

        $("freeformProtectNone").disabled =
            busy || count === 0;

        $("freeformProtectManual").disabled =
            busy || !points.some(p =>
                p.mode !== "auto" &&
                !G.isPointProtected(p)
            );

        $("freeformProtectionInfo").textContent =
            count + " geschützt";
    }

    function changePointMode(mode) {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            selected < 0
        ) return;

        try {

            const next = G.setPointMode(
                points,
                selected,
                mode,
                smoothing()
            );

            commitPointChange(next);

        } catch (error) {

            status(error.message);
            render();
        }
    }

    function createHandles() {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            selected < 0
        ) return;

        const n = points.length;

        const p = points[selected];

        const previous =
            points[(selected - 1 + n) % n];

        const following =
            points[(selected + 1) % n];

        const mode = p.mode === "auto"
            ? "smooth"
            : p.mode;

        const existing = G.getHandles(
            points, selected, smoothing()
        );

        let dx = existing.handleOut.x;
        let dy = existing.handleOut.y;

        if (Math.hypot(dx, dy) < 1e-9) {

            dx = -existing.handleIn.x;
            dy = -existing.handleIn.y;
        }

        if (Math.hypot(dx, dy) < 1e-9) {

            dx = following.x - previous.x;
            dy = following.y - previous.y;
        }

        if (Math.hypot(dx, dy) < 1e-9) {

            dx = following.x - p.x;
            dy = following.y - p.y;
        }

        if (Math.hypot(dx, dy) < 1e-9) {

            dx = 1;
            dy = 0;
        }

        const length = Math.hypot(dx, dy);

        dx /= length;
        dy /= length;

        // Grifflänge an benachbarte Segmente anpassen.

        const naturalLength = Math.max(
            5,
            Math.min(
                G.distance(p, previous),
                G.distance(p, following)
            ) / 3
        );

        // Griffe auch bei kleinem Zoom sichtbar machen.

        const anchorScreen = screenPoint(p);

        const directionScreen = screenPoint({
            x: p.x + dx,
            y: p.y + dy
        });

        const screenScale = G.distance(
            anchorScreen, directionScreen
        );

        const visibleLength =
            screenScale > 1e-9
                ? 24 / screenScale
                : naturalLength;

        const handleLength = Math.min(
            8000,
            Math.max(naturalLength, visibleLength)
        );

        const next = points.map(G.copyPoint);

        next[selected] = {
            ...G.copyPoint(p),
            mode,

            handleIn: {
                x: -dx * handleLength,
                y: -dy * handleLength
            },

            handleOut: {
                x: dx * handleLength,
                y: dy * handleLength
            }
        };

        if (commitPointChange(next)) {

            status("Kontrollgriffe erzeugt");
        }
    }

    function editSnapshot() {

        return JSON.stringify({
            points,
            smoothing: smoothing(),
            softEdge: softEdgeSettings
        });
    }

    function recordEdit() {

        const snapshot = editSnapshot();

        if (snapshot === editHistory[editIndex]) {
            return;
        }

        editHistory.splice(editIndex + 1);

        editHistory.push(snapshot);

        if (editHistory.length > EDIT_HISTORY_LIMIT) {
            editHistory.shift();
        }

        editIndex = editHistory.length - 1;
    }

    function moveEditHistory(direction) {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (!source || applying || pointerId !== null) {
            return;
        }

        recordEdit();

        const target = editIndex + direction;

        if (
            target < 0 ||
            target >= editHistory.length
        ) {
            return;
        }

        const snapshot = JSON.parse(
            editHistory[target]
        );

        points = snapshot.points;

        softEdgeSettings =
            FreeformSoftEdgeMask.getSettings(
                snapshot.softEdge
            );

        $("freeformEditSmooth").value =
            Math.round(snapshot.smoothing * 100);

        editIndex = target;
        selected = -1;

        render();
    }

    function removePoint() {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            selected < 0 ||
            points.length <= 3
        ) {
            return;
        }

        const next = points.filter(
            (_, i) => i !== selected
        );

        try {
            G.validate(next);
        } catch (error) {
            status(error.message);
            return;
        }

        recordEdit();

        points = next;
        selected = -1;

        recordEdit();
        render();
    }

    function interpolate(a, b, t) {

        return {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t
        };
    }

    function cubicPoint(a, b, c, d, t) {

        const ab = interpolate(a, b, t);
        const bc = interpolate(b, c, t);
        const cd = interpolate(c, d, t);

        return interpolate(
            interpolate(ab, bc, t),
            interpolate(bc, cd, t),
            t
        );
    }

    function closestContourPoint(target) {

        const path = G.commands(
            points, smoothing()
        );

        let best = null;
        let current = null;
        let edge = 0;

        for (const [command, ...args] of path) {

            if (command === "M") {

                current = {
                    x: args[0],
                    y: args[1]
                };

                continue;
            }

            if (command !== "L" && command !== "C") {
                continue;
            }

            const a = current;

            const end = {
                x: args[args.length - 2],
                y: args[args.length - 1]
            };

            let evaluate;

            if (command === "L") {

                evaluate = t =>
                    interpolate(a, end, t);

            } else {

                const b = {
                    x: args[0],
                    y: args[1]
                };

                const c = {
                    x: args[2],
                    y: args[3]
                };

                evaluate = t =>
                    cubicPoint(a, b, c, end, t);
            }

            const steps = command === "L" ? 1 : 32;

            let previous = evaluate(0);
            let previousScreen = screenPoint(previous);

            for (let j = 1; j <= steps; j++) {

                const t = j / steps;

                const next = evaluate(t);
                const nextScreen = screenPoint(next);

                const dx =
                    nextScreen.x - previousScreen.x;

                const dy =
                    nextScreen.y - previousScreen.y;

                const length = dx * dx + dy * dy;

                const fraction = length
                    ? Math.max(0, Math.min(1,
                        (
                            (target.x - previousScreen.x) * dx +
                            (target.y - previousScreen.y) * dy
                        ) / length
                    ))
                    : 0;

                const curveT =
                    (j - 1 + fraction) / steps;

                const point = evaluate(curveT);

                const distance = G.distance(
                    target, screenPoint(point)
                );

                if (!best || distance < best.distance) {

                    best = {
                        edge,
                        point,
                        distance,
                        t: curveT
                    };
                }

                previous = next;
                previousScreen = nextScreen;
            }

            current = end;
            edge++;
        }

        return best;
    }

    function insertPoint(event) {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            points.length >= G.MAX_POINTS
        ) {
            return;
        }

        event.preventDefault();

        const target = eventPoint(event);

        // Kein neuer Punkt direkt auf einem
        // bereits vorhandenen Ankerpunkt.

        if (points.some(p =>
            G.distance(target, screenPoint(p)) < 10
        )) {
            return;
        }

        let hit;

        try {
            hit = closestContourPoint(target);
        } catch {
            return;
        }

        // Nur in unmittelbarer Naehe der Kontur.

        if (!hit || hit.distance > 10) {
            return;
        }

        if (
            Math.abs(hit.point.x) > 16000 ||
            Math.abs(hit.point.y) > 16000
        ) {
            return;
        }

        const index = hit.edge + 1;

        let next;

        try {

            next = G.splitSegment(
                points,
                hit.edge,
                hit.t,
                smoothing()
            );

        } catch (error) {

            status(error.message);
            return;
        }

        recordEdit();

        points = next;
        selected = index;

        recordEdit();
        render();
    }

    function reset() {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (
            !source ||
            applying ||
            pointerId !== null
        ) return;

        if (editIndex >= 0) recordEdit();

        const geometry = getGeometry(source);

        points = G.upgradeGeometry(geometry).points;

        softEdgeSettings =
            FreeformSoftEdgeMask.getSettings(
                source.designerFreeformSoftEdge
            );

        $("freeformEditSmooth").value =
            Math.round(geometry.smoothing * 100);

        selected = -1;

        recordEdit();
        render();
    }

    function open(obj) {

        if (
            source ||
            !canEdit(obj) ||
            storageBusy ||
            historyBusy ||
            exportBusy ||
            backgroundBusy ||
            overlayImportBusy ||
            projectBusy() ||
            layerDragActive ||
            inlineRenameActive ||
            document.querySelector("dialog[open]")
        ) {
            return;
        }

        if (!canvas.getObjects().includes(obj)) return;

        canvas.discardActiveObject();

        G.validateGeometry(
            getGeometry(obj)
        );

        recordHistory();
        scheduleAutoSave();

        source = obj;
        sourceColor = G.getPhotoColor(obj);

        matrix = obj.calcTransformMatrix().slice();

        oldWidth = obj.width;
        oldHeight = obj.height;
        oldOpacity = obj.opacity;

        storageBusy = true;

        // Original waehrend der Vorschau ausblenden.
        // Konturdaten bleiben unveraendert.

        obj.set("opacity", 0);

        backgroundSelected = false;

        clearGuides();
        updateProperties();
        updateLayers();

        sidebarWasHidden =
            document.body.classList.contains("sidebar-hidden");

        document.body.classList.remove("sidebar-hidden");

        syncSidebarCollapse();

        panel.hidden = false;
        $("freeformEditingContent").scrollTop = 0;
        $("freeformProtectionTools").open = false;
        $("freeformEditingHelp").open = false;
        overlay.hidden = false;

        document.body.classList.add(
            "freeform-drawing",
            "freeform-editing"
        );

        $("freeformEditingName").textContent =
            obj.designerName;

        editHistory = [];
        editIndex = -1;

        reset();

        canvas.requestRenderAll();

        status("Kontur bearbeiten: " + obj.designerName);
    }

    function close() {

        clearSoftCache();

        softEdge.clear();

        contourOffset.clear();
        offsetTransform = null;

        clearContourSimplify();

        if (!source) return;

        const obj = source;

        clearContourSmooth();

        obj.set("opacity", oldOpacity);

        source = null;
        points = [];
        editHistory = [];
        editIndex = -1;
        selected = -1;
        pointerId = null;
        activeHandle = null;
        matrix = null;

        panel.hidden = true;
        overlay.hidden = true;

        document.body.classList.remove(
            "freeform-drawing",
            "freeform-editing"
        );

        document.body.classList.toggle(
            "sidebar-hidden",
            sidebarWasHidden
        );

        syncSidebarCollapse();

        storageBusy = false;

        canvas.setActiveObject(obj);

        obj.setCoords();

        updateProperties();
        updateLayers();
        updateAlignmentButtons();

        canvas.requestRenderAll();
    }

    function cancel() {

        if (!source || applying) return;

        close();

        scheduleAutoSave();

        status("Konturbearbeitung abgebrochen");
    }

    async function apply() {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (!source || applying || pointerId !== null) {
            return;
        }

        applying = true;

        render();

        try {

            G.validateGeometry({
                version: 2,
                smoothing: smoothing(),
                points
            });

            clearSoftCache();

            const originalMask = G.createMask(
                points, smoothing(), sourceColor
            );

            const result =
                await FreeformSoftEdgeMask.create(
                    originalMask,
                    softEdgeSettings,
                    matrix
                );

            G.validateGeometry({
                version: 2,
                smoothing: result.smoothing,
                points: result.points
            });

            let obj = source;

            const converting = isBasicShape(obj);

            // Neuer Mittelpunkt in den Koordinaten
            // der bisherigen Bildmaske.

            const center = fabric.util.transformPoint(
                new fabric.Point(
                    result.x + result.width / 2 -
                        oldWidth / 2,

                    result.y + result.height / 2 -
                        oldHeight / 2
                ),
                matrix
            );

            // PNG zuerst vollstaendig dekodieren.

            const image = await fabric.FabricImage.fromURL(
                result.canvas.toDataURL("image/png")
            );

            // Bestehendes Objekt beibehalten:
            // ID, Name, Ebene, Gruppe und Transformation.

            if (converting) {

                const original = obj;

                const index =
                    canvas.getObjects().indexOf(original);

                if (index < 0) {
                    throw new Error(
                        "Fotoobjekt nicht mehr vorhanden."
                    );
                }

                const properties = {};

                for (const key of [
                    "originX", "originY",
                    "left", "top",
                    "scaleX", "scaleY",
                    "angle", "flipX", "flipY",
                    "skewX", "skewY",
                    "visible",
                    "cornerColor",
                    "cornerStrokeColor",
                    "borderColor",
                    "transparentCorners",
                    "cornerSize",
                    "lockScalingFlip"
                ]) {
                    properties[key] = original[key];
                }

                image.set({
                    ...properties,
                    opacity: oldOpacity,
                    strokeWidth: 0
                });

                for (const key of Object.keys(original)) {

                    if (!key.startsWith("designer")) {
                        continue;
                    }

                    const value = original[key];

                    if (value !== undefined) {
                        image[key] = JSON.parse(
                            JSON.stringify(value)
                        );
                    }
                }

                image.designerType = "photo";
                image.designerShape = "freeform";
                image.designerDetectedShape = "freeform";
                image.designerFrameMode = "manual";

                delete image.designerFramePresets;

                obj = image;

            } else {

                obj.setElement(image.getElement());
            }

            obj.set({
                width: result.width,
                height: result.height,
                cropX: 0,
                cropY: 0,

                designerFreeformColor: sourceColor,

                designerFreeformSoftEdge: {
                    ...softEdgeSettings
                },

                designerFreeformGeometry: {
                    version: 2,
                    points: result.points,
                    smoothing: result.smoothing
                },

                dirty: true
            });

            obj.setPositionByOrigin(
                center,
                "center",
                "center"
            );

            if (converting) {

                const original = source;

                const index =
                    canvas.getObjects().indexOf(original);

                try {

                    canvas.remove(original);
                    canvas.insertAt(index, obj);

                    applyLayerState(obj);
                    obj.setCoords();

                    original.set("opacity", oldOpacity);

                    source = obj;

                } catch (error) {

                    if (canvas.getObjects().includes(obj)) {
                        canvas.remove(obj);
                    }

                    if (!canvas.getObjects().includes(original)) {
                        canvas.insertAt(index, original);
                    }

                    source = original;

                    throw error;
                }
            }

            close();

            recordHistory();
            scheduleAutoSave();

            status("Kontur übernommen: " + obj.designerName);

        } catch (error) {

            console.error(error);
            alert(error.message);

        } finally {

            applying = false;

            if (source) render();
        }
    }

    overlay.addEventListener("pointerdown", event => {

        if (contourSmoothBase || contourSimplifyBase || contourOffset.isActive() || softEdge.isActive()) return;

        if (
            !source ||
            applying ||
            pointerId !== null ||
            event.button !== 0
        ) {
            return;
        }

        event.preventDefault();

        const p = eventPoint(event);

        activeHandle = null;

        const handles = visibleHandles()
            .map(h => ({
                ...h,
                distance: G.distance(p, h.position)
            }))
            .filter(h => h.distance < 9)
            .sort((a, b) => a.distance - b.distance);

        if (handles.length) {

            recordEdit();

            activeHandle = handles[0].key;

            pointerId = event.pointerId;

            overlay.setPointerCapture(pointerId);

            render();

            return;
        }

        let nearest = -1;
        let distance = 10;

        for (let i = 0; i < points.length; i++) {

            const d = G.distance(
                p, screenPoint(points[i])
            );

            if (d < distance) {
                nearest = i;
                distance = d;
            }
        }

        selected = nearest;

        if (nearest >= 0) {

            recordEdit();

            pointerId = event.pointerId;

            overlay.setPointerCapture(pointerId);
        }

        render();
    });

    overlay.addEventListener("pointermove", event => {

        if (
            !source ||
            applying ||
            pointerId !== event.pointerId ||
            selected < 0
        ) {
            return;
        }

        const p = localPoint(event);

        if (
            !Number.isFinite(p.x) ||
            !Number.isFinite(p.y) ||
            Math.abs(p.x) > 16000 ||
            Math.abs(p.y) > 16000
        ) {
            return;
        }

        if (activeHandle) {

            const anchor = points[selected];

            const vector = {
                x: p.x - anchor.x,
                y: p.y - anchor.y
            };

            try {

                const next = G.moveHandle(
                    points,
                    selected,
                    activeHandle,
                    vector,
                    smoothing()
                );

                G.validateGeometry({
                    version: 2,
                    smoothing: smoothing(),
                    points: next
                });

                points = next;

            } catch {
                return;
            }

        } else {

            // Kontrollgriffe bleiben relativ
            // zum Ankerpunkt erhalten.

            points[selected] = {
                ...points[selected],
                x: p.x,
                y: p.y
            };
        }

        render();
    });

    function finishDrag(event) {

        if (pointerId !== event.pointerId) return;

        pointerId = null;
        activeHandle = null;

        recordEdit();
        render();
    }

    overlay.addEventListener(
        "pointerup", finishDrag
    );

    overlay.addEventListener(
        "pointercancel", finishDrag
    );

    overlay.addEventListener(
        "lostpointercapture", finishDrag
    );

    overlay.addEventListener("contextmenu", event => {
        event.preventDefault();
    });

    overlay.addEventListener(
        "dblclick", insertPoint
    );


    $("freeformContourSimplifyOpen").onclick =
        openContourSimplify;

    $("freeformContourSimplifyStrength").addEventListener(
        "input",
        () => {
            previewUndoStrength.Simplify = null;
        }
    );

    $("freeformContourSimplifyStrength").oninput =
        () => scheduleContourSimplify();

    $("freeformContourSimplifyStrength").onchange =
        () => scheduleContourSimplify(0);

    $("freeformContourSimplifyProtect").onchange =
        () => scheduleContourSimplify(0);

    $("freeformContourSimplifyManual").onchange =
        () => scheduleContourSimplify(0);

    $("freeformContourSimplifyReset").onclick = () => {

        previewUndoStrength.Simplify = null;

        $("freeformContourSimplifyStrength").value = 0;

        scheduleContourSimplify(0);
    };

    $("freeformContourSimplifyCancel").onclick =
        cancelContourSimplify;

    $("freeformContourSimplifyApply").onclick =
        applyContourSimplify;

    $("freeformContourSmoothOpen").onclick =
        openContourSmooth;

    $("freeformContourSmoothStrength").addEventListener(
        "input",
        () => {
            previewUndoStrength.Smooth = null;
        }
    );

    $("freeformContourSmoothStrength").oninput =
        scheduleContourSmooth;

    $("freeformContourSmoothStrength").onchange =
        calculateContourSmooth;

    $("freeformContourSmoothProtect").onchange =
        calculateContourSmooth;

    $("freeformContourSmoothPreserve").onchange =
        calculateContourSmooth;

    $("freeformContourSmoothReset").onclick = () => {

        previewUndoStrength.Smooth = null;

        $("freeformContourSmoothStrength").value = 0;

        calculateContourSmooth();
    };

    $("freeformContourSmoothCancel").onclick =
        cancelContourSmooth;

    $("freeformContourSmoothApply").onclick =
        applyContourSmooth;

    $("freeformEditSmooth").oninput = render;

    $("freeformEditSmooth").onchange = () => {
        if (!source || applying) return;

        recordEdit();
        render();
    };

    $("freeformPointProtected").onchange = () => {
        changePointProtection(
            $("freeformPointProtected").checked
        );
    };

    $("freeformProtectAll").onclick =
        () => changeContourProtection("all");

    $("freeformProtectNone").onclick =
        () => changeContourProtection("none");

    $("freeformProtectManual").onclick =
        () => changeContourProtection("manual");

    $("freeformPointMode").onchange = () => {

        changePointMode(
            $("freeformPointMode").value
        );
    };

    $("freeformCreateHandles").onclick =
        createHandles;

    $("freeformResetHandles").onclick =
        () => changePointMode("auto");

    $("freeformEditUndo").onclick =
        () => moveEditHistory(-1);

    $("freeformEditRedo").onclick =
        () => moveEditHistory(1);

    $("freeformEditRemove").onclick =
        removePoint;
    $("freeformEditReset").onclick = reset;
    $("freeformEditCancel").onclick = () => {

        if (softEdge.isActive()) {
            softEdge.cancel();
            return;
        }

        if (contourOffset.isActive()) {
            contourOffset.cancel();
            return;
        }
        cancel();
    };
    $("freeformEditApply").onclick = apply;

    window.addEventListener("keydown", event => {

        if (!source) return;

        event.stopImmediatePropagation();

        if (applying) {

            event.preventDefault();
            return;
        }


        if (softEdge.isActive()) {

            if (softEdge.handleHistory(event)) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();
                softEdge.cancel();

            } else if (event.key === "Enter") {

                event.preventDefault();
                softEdge.apply();
            }

            return;
        }

        if (contourOffset.isActive()) {

            if (contourOffset.handleHistory(event)) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();
                contourOffset.cancel();

            } else if (event.key === "Enter") {

                event.preventDefault();
                contourOffset.apply();

            }

            return;
        }

        if (contourSimplifyBase) {

            if (handlePreviewHistory(event, "Simplify")) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();

                cancelContourSimplify();

            } else if (event.key === "Enter") {

                event.preventDefault();

                applyContourSimplify();

            } else if (
                event.ctrlKey ||
                event.metaKey ||
                event.key === "Delete"
            ) {

                event.preventDefault();
            }

            return;
        }

        if (contourSmoothBase) {

            if (handlePreviewHistory(event, "Smooth")) {
                return;
            }

            if (event.key === "Escape") {

                event.preventDefault();

                cancelContourSmooth();

            } else if (event.key === "Enter") {

                event.preventDefault();

                applyContourSmooth();

            } else if (
                event.ctrlKey ||
                event.metaKey ||
                event.key === "Delete"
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

            moveEditHistory(
                event.shiftKey ? 1 : -1
            );

            return;
        }

        if (modifier && key === "y") {

            event.preventDefault();
            moveEditHistory(1);

            return;
        }

        if (event.key === "Delete") {

            event.preventDefault();
            removePoint();

            return;
        }

        if (event.key === "Escape") {

            event.preventDefault();
            cancel();

        } else if (event.key === "Enter") {

            event.preventDefault();
            apply();
        }

    }, true);

    window.addEventListener("click", event => {

        if (!source) return;

        if (
            panel.contains(event.target) ||
            event.target.closest("#sidebarResizer") ||
            event.target === overlay ||
            event.target.closest(".zoom-control")
        ) {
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

    document.addEventListener(
        "scroll", render, true
    );

    canvas.on("after:render", render);

    return {
        open,
        canEdit,
        isActive: () => !!source
    };

})();


// Konturbearbeitung per Doppelklick

canvas.on("mouse:dblclick", event => {

    const obj = event.target;

    if (FreeformEditing.isActive()) return;

    if (!FreeformEditing.canEdit(obj)) return;

    const active = canvas.getActiveObjects();

    if (active.length !== 1 || active[0] !== obj) {
        return;
    }

    FreeformEditing.open(obj);
});

