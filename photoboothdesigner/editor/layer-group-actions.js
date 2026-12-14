"use strict";

function findLayerGroup(id) {

    return getLayerGroups().find(
        group => group.id === id
    ) || null;
}

function canEditLayerGroup(group) {

    return !!group &&
        group.objects.length > 0 &&
        group.objects.every(obj =>
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false
        );
}

function promptLayerGroupRename(id) {

    if (groupActionBusy()) return false;

    const group = findLayerGroup(id);

    if (!group) return false;

    const name = prompt("Gruppenname:", group.name);

    return name !== null &&
        renameLayerGroup(id, name);
}

function moveLayerGroup(id, direction) {

    if (groupActionBusy()) return false;

    const group = findLayerGroup(id);

    if (!group) return false;

    return moveSelectedLayers(
        group.objects, direction, true
    );
}

function deleteLayerGroup(id) {

    if (groupActionBusy()) return false;

    const group = findLayerGroup(id);

    if (!canEditLayerGroup(group)) return false;

    canvas.discardActiveObject();

    backgroundSelected = false;

    restoreSelection(group.objects);

    removePhoto();

    status(group.name + " gelöscht.");

    return true;
}

async function duplicateLayerGroup(id) {

    if (groupActionBusy()) return false;

    const group = findLayerGroup(id);

    if (!canEditLayerGroup(group)) return false;

    if (
        canvas.getObjects().length +
        group.objects.length > 500
    ) {
        status("Maximal 500 Objekte erlaubt.");
        return false;
    }

    recordHistory();

    const previousSelection = [
        ...canvas.getActiveObjects()
    ];

    const previousPointerEvents =
        document.body.style.pointerEvents;

    const copies = [];

    storageBusy = true;

    document.body.style.pointerEvents = "none";

    let success = false;

    try {

        canvas.discardActiveObject();

        const newId = "grp-" + newDesignerId();

        const names = new Set(
            getLayerGroups().map(group => group.name)
        );

        const base = group.name.slice(0, 100);

        let newName = base + " – Kopie";
        let number = 2;

        while (names.has(newName)) {
            newName = base + " – Kopie " + number++;
        }

        // Zuerst alle Objekte vollständig kopieren.

        for (const obj of group.objects) {

            const copy = await obj.clone(
                CUSTOM_PROPERTIES
            );

            for (const key of CUSTOM_PROPERTIES) {

                if (obj[key] !== undefined) {
                    copy[key] = structuredClone(obj[key]);
                }
            }

            copy.designerId = newDesignerId();
            copy.designerGroupId = newId;
            copy.designerGroupName = newName;
            copy.designerName =
                obj.designerName.slice(0, 110) + " – Kopie";

            copy.designerLocked = false;

            copy.set({
                left: obj.left + 60,
                top: obj.top + 60,
                visible: true
            });

            applyLayerState(copy);

            copies.push(copy);
        }

        // Erst nach erfolgreichem Kopieren einfügen.

        for (const copy of copies) {
            canvas.add(copy);
            copy.setCoords();
        }

        backgroundSelected = false;

        restoreSelection(copies);

        success = true;

    } catch (error) {

        canvas.discardActiveObject();

        for (const copy of copies) {
            if (canvas.getObjects().includes(copy)) {
                canvas.remove(copy);
            }
        }

        restoreSelection(previousSelection);

        console.error(error);

        status(
            "Gruppe konnte nicht dupliziert werden: " +
            error.message
        );

    } finally {

        storageBusy = false;

        document.body.style.pointerEvents =
            previousPointerEvents;
    }

    updateLayers();
    updateProperties();
    updateAlignmentButtons();

    if (success) {

        recordHistory();
        scheduleAutoSave();

        status(
            "Gruppe dupliziert: " +
            copies.length + " Objekte."
        );
    }

    return success;
}

console.log("Erweiterte Gruppenaktionen bereit.");
