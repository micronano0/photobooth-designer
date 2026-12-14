"use strict";

let layerDrag = null;

function clearDropMarkers() {
    document.querySelectorAll(
        ".layer-drop-before, .layer-drop-after, .layer-drop-inside"
    ).forEach(row => {
        row.classList.remove(
            "layer-drop-before",
            "layer-drop-after",
            "layer-drop-inside"
        );
    });
}

function startLayerDrag(
    event, obj, row, grip, groupItems = null
) {
    if (
        layerDragActive ||
        inlineRenameActive ||
        historyBusy ||
        storageBusy ||
        event.button !== 0
    ) return;

    event.preventDefault();
    event.stopPropagation();

    if (
        exportBusy ||
        backgroundBusy ||
        overlayImportBusy ||
        projectBusy()
    ) return;

    const items = groupItems
        ? [...groupItems]
        : obj.designerGroupId
            ? [obj]
            : getLayerMoveObjects(obj);

    if (!items.length) return;

    // Gemischte Mehrfachauswahlen nicht versehentlich
    // aus bestehenden Gruppen herausloesen.

    if (
        !groupItems &&
        items.length > 1 &&
        items.some(item => item.designerGroupId)
    ) {
        status(
            "Bitte Gruppen am Gruppenordner verschieben."
        );
        return;
    }

    // Verteilte Altgruppen zuerst zusammenfuehren.

    if (hasDistributedLayerGroups(canvas.getObjects())) {

        status(
            "Bitte zuerst verteilte Gruppen zusammenfuehren."
        );

        return;
    }

    layerDragActive = true;

    layerDrag = {
        object: obj,
        items: items,
        groupDrag: groupItems !== null,
        destinationGroup: null,
        row: row,
        grip: grip,
        pointerId: event.pointerId,
        startY: event.clientY,
        target: null,
        before: true,
        moved: false
    };

    grip.setPointerCapture(event.pointerId);

    $("layers").querySelectorAll(".layer-entry")
        .forEach(entry => {

            if (items.includes(entry.layerObject)) {
                entry.classList.add("layer-drag-source");
            }
        });
    $("layers").querySelectorAll(".layer-group-header")
        .forEach(header => {

            const group = findLayerGroup(
                header.dataset.groupId
            );

            if (
                group &&
                group.objects.every(obj => items.includes(obj))
            ) {
                header.classList.add("layer-drag-source");
            }
        });

    document.body.classList.add("layer-dragging");

    grip.addEventListener(
        "pointermove", moveLayerDrag
    );

    grip.addEventListener(
        "pointerup", finishLayerDrag
    );

    grip.addEventListener(
        "pointercancel", cancelLayerDrag
    );

    grip.addEventListener(
        "lostpointercapture", cancelLayerDrag
    );
}

function moveLayerDrag(event) {
    if (!layerDrag ||
        event.pointerId !== layerDrag.pointerId) return;

    event.preventDefault();

    if (Math.abs(
        event.clientY - layerDrag.startY
    ) > 4) {
        layerDrag.moved = true;
    }

    if (!layerDrag.moved) return;

    clearDropMarkers();

    const list = $("layers");

    const excluded = new Set(layerDrag.items);

    const entries = [...list.querySelectorAll(
        ".layer-entry, .layer-group-header"
    )];

    const targets = [];

    layerDrag.target = null;
    layerDrag.destinationGroup = null;

    for (let i = 0; i < entries.length; i++) {

        const entry = entries[i];

        if (entry.classList.contains("layer-group-header")) {

            const group = findLayerGroup(
                entry.dataset.groupId
            );

            if (!group) continue;

            const segment = [];

            let j = i + 1;

            while (
                j < entries.length &&
                entries[j].classList.contains("layer-entry") &&
                entries[j].layerObject?.designerGroupId ===
                    group.id
            ) {
                segment.push(entries[j]);
                j++;
            }

            i = j - 1;

            const remaining = segment.filter(row =>
                !excluded.has(row.layerObject)
            );

            if (!remaining.length) continue;

            const visible = remaining.filter(row =>
                !row.classList.contains("layer-group-collapsed")
            );

            targets.push({
                group: group,
                header: entry,
                rows: visible,
                first: remaining[0].layerObject,
                last: remaining[remaining.length - 1]
                    .layerObject,
                firstRow: entry,
                lastRow: visible.length
                    ? visible[visible.length - 1]
                    : entry
            });

            continue;
        }

        if (excluded.has(entry.layerObject)) continue;

        if (
            entry.classList.contains("layer-group-collapsed")
        ) continue;

        targets.push({
            group: null,
            first: entry.layerObject,
            last: entry.layerObject,
            firstRow: entry,
            lastRow: entry
        });
    }

    if (!targets.length) return;

    function setDrop(
        target, before, marker, group = null, inside = false
    ) {

        layerDrag.target = target;
        layerDrag.before = before;
        layerDrag.destinationGroup = group;

        marker.classList.add(
            inside
                ? "layer-drop-inside"
                : before
                    ? "layer-drop-before"
                    : "layer-drop-after"
        );
    }

    const y = event.clientY;

    let found = false;

    for (const target of targets) {

        const top = target.firstRow
            .getBoundingClientRect().top;

        const bottom = target.lastRow
            .getBoundingClientRect().bottom;

        if (y < top) {

            setDrop(
                target.first, true, target.firstRow
            );

            found = true;
            break;
        }

        if (y > bottom) continue;

        // Gruppenordner werden niemals verschachtelt.

        if (!target.group || layerDrag.groupDrag) {

            const before = y < (top + bottom) / 2;

            setDrop(
                before ? target.first : target.last,
                before,
                before ? target.firstRow : target.lastRow
            );

            found = true;
            break;
        }

        const rect = target.header.getBoundingClientRect();

        const upper = rect.top + rect.height * 0.25;
        const lower = rect.bottom - rect.height * 0.25;

        // Oberes Viertel: vor der Gruppe.

        if (y < upper) {

            setDrop(
                target.first, true, target.header
            );

        // Mittlere Haelfte: in die Gruppe.

        } else if (y <= lower) {

            setDrop(
                target.first,
                true,
                target.header,
                target.group,
                true
            );

        // Unteres Viertel: hinter der Gruppe.

        } else if (y <= rect.bottom) {

            setDrop(
                target.last, false, target.lastRow
            );

        // Sichtbare Gruppenmitglieder: interne Reihenfolge.

        } else {

            let row = target.rows[target.rows.length - 1];
            let before = false;

            for (const candidate of target.rows) {

                const r = candidate.getBoundingClientRect();

                if (y < r.top + r.height / 2) {

                    row = candidate;
                    before = true;
                    break;
                }
            }

            if (row) {

                setDrop(
                    row.layerObject,
                    before,
                    row,
                    target.group
                );
            }
        }

        found = true;
        break;
    }

    if (!found) {

        const last = targets[targets.length - 1];

        setDrop(
            last.last, false, last.lastRow
        );
    }

    // Bei langen Ebenenlisten automatisch scrollen.

    const sidebar = list;

    if (sidebar) {
        const rect = sidebar.getBoundingClientRect();

        if (event.clientY < rect.top + 35) {
            sidebar.scrollTop -= 12;
        } else if (event.clientY > rect.bottom - 35) {
            sidebar.scrollTop += 12;
        }
    }
}

function cleanupLayerDrag() {
    if (!layerDrag) return;

    const drag = layerDrag;

    layerDrag = null;
    layerDragActive = false;

    drag.grip.removeEventListener(
        "pointermove", moveLayerDrag
    );

    drag.grip.removeEventListener(
        "pointerup", finishLayerDrag
    );

    drag.grip.removeEventListener(
        "pointercancel", cancelLayerDrag
    );

    drag.grip.removeEventListener(
        "lostpointercapture", cancelLayerDrag
    );

    if (drag.grip.hasPointerCapture(drag.pointerId)) {
        drag.grip.releasePointerCapture(
            drag.pointerId
        );
    }

    document.querySelectorAll(".layer-drag-source")
        .forEach(row =>
            row.classList.remove("layer-drag-source")
        );

    clearDropMarkers();

    document.body.classList.remove(
        "layer-dragging"
    );

    return drag;
}

function finishLayerDrag(event) {
    if (!layerDrag ||
        event.pointerId !== layerDrag.pointerId) return;

    const drag = cleanupLayerDrag();

    if (!drag.moved || !drag.target) {
        updateLayers();
        return;
    }

    const listRect = $("layers").getBoundingClientRect();

    // Außerhalb der Ebenenliste loslassen = abbrechen.

    if (
        event.clientX < listRect.left - 20 ||
        event.clientX > listRect.right + 20 ||
        event.clientY < listRect.top - 20 ||
        event.clientY > listRect.bottom + 20
    ) {
        updateLayers();
        return;
    }

    const original = canvas.getObjects();

    const items = [...original].reverse()
        .filter(obj => drag.items.includes(obj));

    if (items.length !== drag.items.length) {
        updateLayers();
        return;
    }

    const order = [...original].reverse()
        .filter(obj => !items.includes(obj));

    const targetIndex = order.indexOf(drag.target);

    if (targetIndex < 0) {
        updateLayers();
        return;
    }

    order.splice(
        targetIndex + (drag.before ? 0 : 1),
        0,
        ...items
    );

    const membership = drag.groupDrag
        ? undefined
        : drag.destinationGroup;

    if (!applyLayerOrder(
        order.reverse(), items, membership
    )) {
        updateLayers();
    }

}

function cancelLayerDrag() {
    cleanupLayerDrag();
    updateLayers();
}

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && layerDragActive) {
        event.preventDefault();
        cancelLayerDrag();
    }
});

console.log("Drag & Drop v0.6.4 bereit");
