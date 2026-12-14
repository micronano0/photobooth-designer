"use strict";

let alignmentGuides = [];

function gridDistance() {
    const value = Number($("gridSize").value);

    return Number.isFinite(value)
        ? Math.max(10, Math.min(500, value))
        : 100;
}

function selectedObjects() {
    return canvas.getActiveObjects();
}

function objectBounds(obj) {
    const b = obj.getBoundingRect();

    return {
        left: b.left,
        top: b.top,
        right: b.left + b.width,
        bottom: b.top + b.height,
        width: b.width,
        height: b.height,
        centerX: b.left + b.width / 2,
        centerY: b.top + b.height / 2
    };
}

function moveObject(obj, dx, dy) {
    obj.set({
        left: obj.left + dx,
        top: obj.top + dy
    });

    obj.setCoords();
}

// Raster ausschließlich auf der Editor-Arbeitsfläche.

canvas.on("after:render", ({ctx}) => {
    const zoom = canvas.getZoom();

    ctx.save();
    ctx.transform(...canvas.viewportTransform);

    ctx.beginPath();
    ctx.rect(0, 0, designWidth, designHeight);
    ctx.clip();

    if ($("showGrid").checked) {
        const step = gridDistance();

        ctx.lineWidth = 1 / zoom;
        ctx.strokeStyle = "rgba(100,120,145,0.28)";

        ctx.beginPath();

        for (let x = step; x < designWidth; x += step) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, designHeight);
        }

        for (let y = step; y < designHeight; y += step) {
            ctx.moveTo(0, y);
            ctx.lineTo(designWidth, y);
        }

        ctx.stroke();
    }

    if ($("showGuides").checked) {
        ctx.strokeStyle = "#ed389c";
        ctx.lineWidth = 1.5 / zoom;
        ctx.setLineDash([6 / zoom, 4 / zoom]);

        for (const guide of alignmentGuides) {
            ctx.beginPath();

            if (guide.axis === "x") {
                ctx.moveTo(guide.value, 0);
                ctx.lineTo(guide.value, designHeight);
            } else {
                ctx.moveTo(0, guide.value);
                ctx.lineTo(designWidth, guide.value);
            }

            ctx.stroke();
        }
    }

    ctx.restore();
});

// Nächstgelegenen magnetischen Ausrichtungspunkt finden.

function nearestSnap(values, targets, tolerance) {
    let best = null;

    for (const value of values) {
        for (const target of targets) {
            const delta = target - value;

            if (
                Math.abs(delta) <= tolerance &&
                (!best ||
                 Math.abs(delta) < Math.abs(best.delta))
            ) {
                best = {delta, target};
            }
        }
    }

    return best;
}

canvas.on("object:moving", event => {
    const obj = event.target;
    if (!obj) return;

    alignmentGuides = [];

    // Magnetisches Raster.

    if ($("snapGrid").checked) {
        const step = gridDistance();

        obj.set({
            left: Math.round(obj.left / step) * step,
            top: Math.round(obj.top / step) * step
        });

        obj.setCoords();
    }

    // Magnetische Hilfslinien.

    if ($("showGuides").checked) {
        const b = objectBounds(obj);
        const tolerance = 6 / canvas.getZoom();

        const targetsX = [
            0, designWidth / 2, designWidth
        ];

        const targetsY = [
            0, designHeight / 2, designHeight
        ];

        const selected = selectedObjects();

        for (const other of canvas.getObjects()) {
            if (
                other === obj ||
                selected.includes(other) ||
                !other.visible
            ) continue;

            const ob = objectBounds(other);

            targetsX.push(
                ob.left, ob.centerX, ob.right
            );

            targetsY.push(
                ob.top, ob.centerY, ob.bottom
            );
        }

        const sx = nearestSnap(
            [b.left, b.centerX, b.right],
            targetsX,
            tolerance
        );

        const sy = nearestSnap(
            [b.top, b.centerY, b.bottom],
            targetsY,
            tolerance
        );

        // Bei aktivem Raster hat dieses Vorrang.

        if (!$("snapGrid").checked) {
            moveObject(
                obj,
                sx ? sx.delta : 0,
                sy ? sy.delta : 0
            );
        }

        if (sx && (
            !$("snapGrid").checked ||
            Math.abs(sx.delta) < 0.01
        )) {
            alignmentGuides.push({
                axis: "x",
                value: sx.target
            });
        }

        if (sy && (
            !$("snapGrid").checked ||
            Math.abs(sy.delta) < 0.01
        )) {
            alignmentGuides.push({
                axis: "y",
                value: sy.target
            });
        }
    }

    updateProperties();
    canvas.requestRenderAll();
});

function clearGuides() {
    alignmentGuides = [];
    canvas.requestRenderAll();
}

canvas.on("mouse:up", clearGuides);
canvas.on("object:modified", clearGuides);
canvas.on("selection:cleared", clearGuides);

// Auswahl nach einer Ausrichtungsaktion wiederherstellen.

function restoreSelection(objects) {
    if (objects.length === 1) {
        canvas.setActiveObject(objects[0]);
    } else if (objects.length > 1) {
        canvas.setActiveObject(
            new fabric.ActiveSelection(objects, {
                canvas: canvas
            })
        );
    }

    canvas.requestRenderAll();
    updateProperties();
    updateLayers();
}

function finishAlignment(objects, message) {
    restoreSelection(objects);

    recordHistory();
    scheduleAutoSave();

    status(message);
}

// Gruppenbezogene Ausrichtungseinheiten.

function getAlignmentUnits(objects = selectedObjects()) {

    // Optional Gruppenmitglieder einzeln behandeln.

    if ($("alignGroupMembers").checked) {
        return objects.map(obj => [obj]);
    }


    const selected = new Set(objects);
    const units = [];
    const processed = new Set();

    for (const obj of objects) {

        if (processed.has(obj)) continue;

        const group = getLayerGroup(obj);

        if (group && group.objects.every(
            member => selected.has(member)
        )) {

            units.push([...group.objects]);

            group.objects.forEach(
                member => processed.add(member)
            );

        } else {

            units.push([obj]);
            processed.add(obj);
        }
    }

    return units;
}

function alignmentSelectionBlocked(objects) {

    if (objects.some(obj =>
        !obj.visible ||
        obj.designerLocked ||
        obj.selectable === false
    )) return true;

    // Einzelne Gruppenmitglieder bleiben bearbeitbar.

    if ($("alignGroupMembers").checked) return false;

    if (objects.length < 2) return false;

    const groups = getLayerGroups().filter(group =>
        group.objects.some(obj => objects.includes(obj))
    );

    return groups.some(group =>
        group.objects.some(obj =>
            !obj.visible ||
            obj.designerLocked ||
            obj.selectable === false
        )
    );
}

function alignmentUnitBounds(unit) {

    const bounds = unit.map(objectBounds);

    const left = Math.min(...bounds.map(b => b.left));
    const top = Math.min(...bounds.map(b => b.top));
    const right = Math.max(...bounds.map(b => b.right));
    const bottom = Math.max(...bounds.map(b => b.bottom));

    return {
        left,
        top,
        right,
        bottom,
        width: right - left,
        height: bottom - top,
        centerX: (left + right) / 2,
        centerY: (top + bottom) / 2
    };
}

function moveAlignmentUnit(unit, dx, dy) {

    for (const obj of unit) {
        moveObject(obj, dx, dy);
    }
}

// Einzelobjekte an der Arbeitsfläche ausrichten.
// Mehrere Objekte relativ zueinander ausrichten.

function alignObjects(mode) {
    if (groupActionBusy()) return;

    const objects = [...selectedObjects()];
    if (!objects.length) return;

    if (alignmentSelectionBlocked(objects)) {
        status("Ausrichtung gesperrt: Gruppenmitglieder prüfen.");
        return;
    }

    const units = getAlignmentUnits(objects);

    recordHistory();

    canvas.discardActiveObject();

    const bounds = units.map(alignmentUnitBounds);

    const reference = units.length === 1
        ? {
            left: 0,
            top: 0,
            right: designWidth,
            bottom: designHeight,
            centerX: designWidth / 2,
            centerY: designHeight / 2
        }
        : {
            left: Math.min(...bounds.map(b => b.left)),
            top: Math.min(...bounds.map(b => b.top)),
            right: Math.max(...bounds.map(b => b.right)),
            bottom: Math.max(...bounds.map(b => b.bottom))
        };

    reference.centerX =
        (reference.left + reference.right) / 2;

    reference.centerY =
        (reference.top + reference.bottom) / 2;

    for (const unit of units) {
        const b = alignmentUnitBounds(unit);

        let dx = 0;
        let dy = 0;

        switch (mode) {
            case "left":
                dx = reference.left - b.left;
                break;

            case "center":
                dx = reference.centerX - b.centerX;
                break;

            case "right":
                dx = reference.right - b.right;
                break;

            case "top":
                dy = reference.top - b.top;
                break;

            case "middle":
                dy = reference.centerY - b.centerY;
                break;

            case "bottom":
                dy = reference.bottom - b.bottom;
                break;
        }

        moveAlignmentUnit(unit, dx, dy);
    }

    finishAlignment(
        objects,
        units.length + " Ausrichtungseinheiten ausgerichtet."
    );
}

// Gleichmäßige Abstände zwischen den Objektkanten.

function distributeObjects(axis) {
    if (groupActionBusy()) return;

    const objects = [...selectedObjects()];

    if (alignmentSelectionBlocked(objects)) {
        status("Verteilung gesperrt: Gruppenmitglieder prüfen.");
        return;
    }

    const units = getAlignmentUnits(objects);

    if (units.length < 3) {
        status("Mindestens drei Ausrichtungseinheiten auswählen.");
        return;
    }

    recordHistory();

    canvas.discardActiveObject();

    const horizontal = axis === "x";

    const startKey = horizontal ? "left" : "top";
    const endKey = horizontal ? "right" : "bottom";
    const sizeKey = horizontal ? "width" : "height";

    const items = units.map(unit => ({
        unit,
        bounds: alignmentUnitBounds(unit)
    }));

    items.sort(
        (a, b) =>
            a.bounds[startKey] - b.bounds[startKey]
    );

    const canvasSize = horizontal
        ? designWidth
        : designHeight;

    let start = items[0].bounds[startKey];

    let end = Math.max(
        ...items.map(item => item.bounds[endKey])
    );

    const totalSize = items.reduce(
        (sum, item) => sum + item.bounds[sizeKey],
        0
    );

    // Keine Verteilung, wenn die Einheiten
    // insgesamt nicht auf die Vorlage passen.

    if (totalSize > canvasSize) {
        restoreSelection(objects);
        status(
            "Nicht genug Platz zum " +
            (horizontal ? "horizontalen" : "vertikalen") +
            " Verteilen."
        );
        return;
    }

    // Vorhandenen Bereich beibehalten, sofern
    // ausreichend Platz vorhanden ist.

    start = Math.max(0, start);
    end = Math.min(canvasSize, end);

    // Bei Platzmangel die gesamte Vorlagengröße nutzen.

    if (end - start < totalSize) {
        start = 0;
        end = canvasSize;
    }

    const gap = Math.max(
        0,
        (end - start - totalSize) /
        (items.length - 1)
    );

    let position = start;

    for (const item of items) {
        const delta =
            position - item.bounds[startKey];

        moveAlignmentUnit(
            item.unit,
            horizontal ? delta : 0,
            horizontal ? 0 : delta
        );

        position += item.bounds[sizeKey] + gap;
    }

    finishAlignment(
        objects,
        "Gleichmäßiger Abstand: " +
        Math.round(gap) + " px"
    );
}

function selectAllObjects() {
    if (historyBusy || storageBusy) return;

    canvas.discardActiveObject();

    restoreSelection(
        canvas.getObjects().filter(
            obj => obj.visible && obj.selectable
        )
    );
}

function updateAlignmentButtons() {
    const objects = selectedObjects();
    const count = objects.length;

    const unitCount = getAlignmentUnits(objects).length;
    const blocked = alignmentSelectionBlocked(objects);

    for (const id of [
        "alignLeft",
        "alignCenter",
        "alignRight",
        "alignTop",
        "alignMiddle",
        "alignBottom"
    ]) {
        $(id).disabled = unitCount === 0 || blocked;
    }

    $("distributeH").disabled = unitCount < 3 || blocked;
    $("distributeV").disabled = unitCount < 3 || blocked;

    $("selectAll").disabled =
        canvas.getObjects().length === 0;

    // Einzelobjekt-Funktionen bei Mehrfachauswahl sperren.

    if (count > 1) {
        for (const id of [
            "duplicate", "remove"
        ]) {
            $(id).disabled = true;
        }
    }
}

$("alignLeft").onclick = () => alignObjects("left");
$("alignCenter").onclick = () => alignObjects("center");
$("alignRight").onclick = () => alignObjects("right");

$("alignTop").onclick = () => alignObjects("top");
$("alignMiddle").onclick = () => alignObjects("middle");
$("alignBottom").onclick = () => alignObjects("bottom");

$("distributeH").onclick = () => distributeObjects("x");
$("distributeV").onclick = () => distributeObjects("y");

$("selectAll").onclick = selectAllObjects;

$("alignGroupMembers").addEventListener(
    "change", () => {
        updateAlignmentButtons();

        status(
            $("alignGroupMembers").checked
                ? "Ausrichtung: Einzelne Gruppenmitglieder"
                : "Ausrichtung: Ganze Gruppen"
        );
    }
);


for (const id of [
    "showGrid", "gridSize", "snapGrid", "showGuides"
]) {
    $(id).addEventListener("change", () => {
        clearGuides();
    });
}

[
    "selection:created",
    "selection:updated",
    "selection:cleared",
    "object:added",
    "object:removed",
    "object:modified"
].forEach(event => {
    canvas.on(event, updateAlignmentButtons);
});



updateAlignmentButtons();

console.log("Ausrichtungswerkzeuge v0.6.1 bereit");
