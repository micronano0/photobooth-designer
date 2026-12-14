"use strict";

function groupActionBusy() {

    return (
        historyBusy ||
        storageBusy ||
        exportBusy ||
        backgroundBusy ||
        overlayImportBusy ||
        projectBusy() ||
        layerDragActive ||
        inlineRenameActive ||
        !!document.querySelector("dialog[open]") ||
        !!canvas.getActiveObject()?.isEditing
    );
}

function getLayerGroups() {

    const groups = new Map();

    for (const obj of canvas.getObjects()) {

        if (!obj.designerGroupId) continue;

        const id = obj.designerGroupId;

        if (!groups.has(id)) {

            groups.set(id, {
                id: id,
                name: obj.designerGroupName || "Gruppe",
                objects: []
            });
        }

        groups.get(id).objects.push(obj);
    }

    return [...groups.values()];
}

function getLayerGroup(obj) {

    if (!obj?.designerGroupId) return null;

    return getLayerGroups().find(
        group => group.id === obj.designerGroupId
    ) || null;
}

function nextLayerGroupName() {

    const names = new Set(
        getLayerGroups().map(group => group.name)
    );

    let number = 1;

    while (names.has("Gruppe " + number)) {
        number++;
    }

    return "Gruppe " + number;
}

function canGroupLayers() {

    const objects = canvas.getActiveObjects();

    return (
        objects.length >= 2 &&
        objects.every(obj =>
            obj.visible &&
            !obj.designerLocked &&
            !obj.designerGroupId
        )
    );
}

function groupSelectedLayers() {

    if (groupActionBusy() || !canGroupLayers()) {
        return false;
    }

    if (hasDistributedLayerGroups(canvas.getObjects())) {
        status("Bitte zuerst verteilte Gruppen zusammenführen.");
        return false;
    }

    const original = [...canvas.getObjects()];
    const selected = new Set(canvas.getActiveObjects());

    const objects = original.filter(obj =>
        selected.has(obj)
    );

    const id = "grp-" + newDesignerId();
    const name = nextLayerGroupName();

    // Position des obersten ausgewählten Objekts.

    const highest = original.indexOf(
        objects[objects.length - 1]
    );

    const order = original.filter(obj =>
        !selected.has(obj)
    );

    const insertAt = original
        .slice(0, highest + 1)
        .filter(obj => !selected.has(obj))
        .length;

    order.splice(insertAt, 0, ...objects);

    recordHistory();

    canvas.discardActiveObject();

    for (const obj of objects) {

        obj.designerGroupId = id;
        obj.designerGroupName = name;
    }

    order.forEach((obj, index) => {
        canvas.moveObjectTo(obj, index);
    });

    backgroundSelected = false;

    restoreSelection(objects);

    updateLayers();
    updateProperties();
    updateAlignmentButtons();

    recordHistory();
    scheduleAutoSave();

    status(
        name + " erstellt: " +
        objects.length + " Objekte."
    );

    return true;
}

function ungroupLayers(id) {

    if (groupActionBusy()) return false;

    const group = getLayerGroups().find(
        item => item.id === id
    );

    if (!group) return false;

    recordHistory();

    for (const obj of group.objects) {

        delete obj.designerGroupId;
        delete obj.designerGroupName;
    }

    updateLayers();
    updateProperties();

    recordHistory();
    scheduleAutoSave();

    status(group.name + ": Gruppierung aufgehoben.");

    return true;
}

function renameLayerGroup(id, name) {

    if (groupActionBusy()) return false;

    const group = getLayerGroups().find(
        item => item.id === id
    );

    name = String(name || "").trim().slice(0, 120);

    if (!group || !name || name === group.name) {
        return false;
    }

    recordHistory();

    for (const obj of group.objects) {
        obj.designerGroupName = name;
    }

    updateLayers();
    updateProperties();

    recordHistory();
    scheduleAutoSave();

    status("Gruppe umbenannt: " + name);

    return true;
}

// Verteilte Gruppenmitglieder erkennen.

function isLayerGroupDistributed(id) {

    const order = canvas.getObjects();

    const indices = [];

    order.forEach((obj, index) => {

        if (obj.designerGroupId === id) {
            indices.push(index);
        }
    });

    if (indices.length < 2) return false;

    return (
        indices[indices.length - 1] -
        indices[0] + 1 !== indices.length
    );
}


// Verteilte Gruppenmitglieder zusammenführen.

function consolidateLayerGroup(id) {

    if (groupActionBusy()) return false;

    const group = findLayerGroup(id);

    if (!group || !isLayerGroupDistributed(id)) {
        return false;
    }

    const original = [...canvas.getObjects()];

    const members = new Set(group.objects);

    const highest = original.lastIndexOf(
        group.objects[group.objects.length - 1]
    );

    const order = original.filter(obj =>
        !members.has(obj)
    );

    let insertAt = original
        .slice(0, highest + 1)
        .filter(obj => !members.has(obj))
        .length;

    // Keine andere zusammenhängende Gruppe aufteilen.

    while (
        insertAt > 0 &&
        insertAt < order.length &&
        order[insertAt - 1].designerGroupId &&
        order[insertAt - 1].designerGroupId ===
            order[insertAt].designerGroupId
    ) {
        insertAt++;
    }

    order.splice(insertAt, 0, ...group.objects);

    if (!applyLayerOrder(order, group.objects)) {
        return false;
    }

    status(
        group.name + ": Gruppenmitglieder zusammengeführt."
    );

    return true;
}


console.log("Logische Gruppenverwaltung bereit.");
