"use strict";

// Einzelne oder mehrere Ebenen gemeinsam verschieben.

function getLayerMoveObjects(obj) {

    const selected = canvas.getActiveObjects();
    const objects = canvas.getObjects();

    if (selected.length > 1 && selected.includes(obj)) {

        return objects.filter(item =>
            selected.includes(item) &&
            item.visible &&
            !item.designerLocked
        );
    }

    return objects.includes(obj) ? [obj] : [];
}

// Prüfen, ob alle Gruppen zusammenhängend sind.

function hasDistributedLayerGroups(order) {

    const seen = new Set();

    let previous = null;

    for (const obj of order) {

        const id = obj.designerGroupId || null;

        if (id && id !== previous) {

            if (seen.has(id)) return true;

            seen.add(id);
        }

        previous = id;
    }

    return false;
}


// Verschiebung innerhalb einer Hierarchieebene.

function reorderLayerUnits(units, selected, direction) {

    const order = [...units];

    if (direction === "front") {

        return [
            ...order.filter(unit => !selected.has(unit)),
            ...order.filter(unit => selected.has(unit))
        ];
    }

    if (direction === "back") {

        return [
            ...order.filter(unit => selected.has(unit)),
            ...order.filter(unit => !selected.has(unit))
        ];
    }

    if (direction === "forward") {

        for (let i = order.length - 2; i >= 0; i--) {

            if (
                selected.has(order[i]) &&
                !selected.has(order[i + 1])
            ) {

                [order[i], order[i + 1]] =
                    [order[i + 1], order[i]];
            }
        }
    }

    if (direction === "backward") {

        for (let i = 1; i < order.length; i++) {

            if (
                selected.has(order[i]) &&
                !selected.has(order[i - 1])
            ) {

                [order[i], order[i - 1]] =
                    [order[i - 1], order[i]];
            }
        }
    }

    return order;
}


// Gruppen als geschlossene Einheiten behandeln.

function calculateLayerOrder(
    items, direction, wholeGroup = false
) {

    const original = [...canvas.getObjects()];

    const selected = new Set(items);

    if (!selected.size) return original;

    // Alte verteilte Gruppen nicht unbemerkt verändern.

    if (hasDistributedLayerGroups(original)) {
        return original;
    }

    const units = [];

    for (const obj of original) {

        const id = obj.designerGroupId || null;

        const previous = units[units.length - 1];

        if (id && previous?.id === id) {

            previous.objects.push(obj);

        } else {

            units.push({
                id: id,
                objects: [obj]
            });
        }
    }

    const affected = units.filter(unit =>
        unit.objects.some(obj => selected.has(obj))
    );

    // Einzelne Mitglieder innerhalb einer Gruppe.

    if (
        !wholeGroup &&
        affected.length === 1 &&
        affected[0].id
    ) {

        const unit = affected[0];

        unit.objects = reorderLayerUnits(
            unit.objects,
            selected,
            direction
        );

        return units.flatMap(item => item.objects);
    }

    // Teilweise ausgewählte Gruppen nicht auseinanderreißen.

    if (
        affected.some(unit =>
            !unit.objects.every(obj => selected.has(obj))
        )
    ) return original;

    // Vollständige Gruppen und Einzelobjekte verschieben.

    return reorderLayerUnits(
        units,
        new Set(affected),
        direction
    ).flatMap(unit => unit.objects);
}

function layerOrderChanged(order) {

    const original = canvas.getObjects();

    return (
        order.length === original.length &&
        order.some((obj, index) =>
            obj !== original[index]
        )
    );
}

function applyLayerOrder(
    order, items, membership = undefined
) {

    if (historyBusy || storageBusy) return false;

    const original = canvas.getObjects();

    if (
        order.length !== original.length ||
        new Set(order).size !== original.length ||
        order.some(obj => !original.includes(obj))
    ) return false;

    const membershipChanged =
        membership !== undefined &&
        items.some(obj =>
            (obj.designerGroupId || null) !==
            (membership?.id || null)
        );

    if (
        !layerOrderChanged(order) &&
        !membershipChanged
    ) return false;

    recordHistory();

    canvas.discardActiveObject();

    if (membership !== undefined) {

        for (const obj of items) {

            if (membership) {

                obj.designerGroupId = membership.id;
                obj.designerGroupName = membership.name;

            } else {

                delete obj.designerGroupId;
                delete obj.designerGroupName;
            }
        }
    }

    order.forEach((obj, index) => {

        canvas.moveObjectTo(obj, index);
    });

    backgroundSelected = false;

    const selected = order.filter(obj =>
        items.includes(obj) &&
        obj.visible &&
        !obj.designerLocked
    );

    restoreSelection(selected);

    updateAlignmentButtons();

    recordHistory();
    scheduleAutoSave();

    if (membershipChanged) {

        status(
            membership
                ? membership.name + ": Objekte hinzugefuegt."
                : "Objekte aus Gruppe entfernt."
        );

        return true;
    }

    status(
        items.length === 1
            ? items[0].designerName +
                ": Ebenenreihenfolge geändert."
            : items.length +
                " Ebenen gemeinsam verschoben."
    );

    return true;
}

function moveSelectedLayers(
    items, direction, wholeGroup = false
) {

    const order = calculateLayerOrder(
        items,
        direction,
        wholeGroup
    );

    return applyLayerOrder(order, items);
}

console.log("Gemeinsame Ebenen-Verschiebelogik bereit.");
