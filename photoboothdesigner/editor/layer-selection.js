"use strict";

(function () {

    const list = $("layers");

    let selectionAnchor = null;

    function busy() {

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

    function selectable(obj) {

        return (
            obj &&
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false
        );
    }

    function applySelection(objects) {

        const selected = new Set(
            objects.filter(selectable)
        );

        // Originale Stapelreihenfolge beibehalten.

        const ordered = canvas.getObjects()
            .filter(obj => selected.has(obj));

        canvas.discardActiveObject();

        backgroundSelected = false;

        restoreSelection(ordered);

        updateAlignmentButtons();

        if (ordered.length === 0) {

            status("Auswahl aufgehoben.");

        } else if (ordered.length === 1) {

            status(ordered[0].designerName + " ausgewählt.");

        } else {

            status(ordered.length + " Ebenen ausgewählt.");
        }
    }

    list.addEventListener("click", event => {

        const header = event.target.closest(
            ".layer-group-name"
        );

        if (header) {

            const group = findLayerGroup(
                header.closest(".layer-group-header")
                    .dataset.groupId
            );

            if (!group) return;

            if (busy()) {
                event.preventDefault();
                event.stopImmediatePropagation();
                return;
            }

            const members = group.objects.filter(selectable);

            if (!members.length) return;

            const ctrl = event.ctrlKey || event.metaKey;
            const shift = event.shiftKey;

            const order = [...canvas.getObjects()].reverse();

            if (!ctrl && !shift) {
                selectionAnchor = members[members.length - 1];
                return;
            }

            event.preventDefault();
            event.stopImmediatePropagation();

            lastLayerClick = null;
            lastLayerClickTime = 0;

            const current = canvas.getActiveObjects()
                .filter(selectable);

            if (shift) {

                let anchor = selectionAnchor;

                if (!order.includes(anchor) ||
                    !selectable(anchor)) {

                    anchor = current[0] ||
                        members[members.length - 1];

                    selectionAnchor = anchor;
                }

                const indices = [
                    order.indexOf(anchor),
                    ...group.objects.map(obj => order.indexOf(obj))
                ];

                const range = order.slice(
                    Math.min(...indices),
                    Math.max(...indices) + 1
                );

                // Gruppen im Auswahlbereich vervollstaendigen.

                const expanded = new Set(range);

                for (const obj of range) {

                    const itemGroup = getLayerGroup(obj);

                    if (itemGroup) {
                        itemGroup.objects.forEach(
                            item => expanded.add(item)
                        );
                    }
                }

                applySelection(
                    ctrl
                        ? [...current, ...expanded]
                        : [...expanded]
                );

            } else {

                const selected = new Set(current);

                const allSelected = members.every(
                    obj => selected.has(obj)
                );

                for (const obj of members) {

                    if (allSelected) {
                        selected.delete(obj);
                    } else {
                        selected.add(obj);
                    }
                }

                selectionAnchor = members[members.length - 1];

                applySelection([...selected]);
            }

            return;
        }

        const button = event.target.closest(".layer-row");

        if (!button) return;

        if (button.classList.contains("layer-background")) {

            selectionAnchor = null;
            return;
        }

        const row = button.closest(".layer-entry");
        const obj = row?.layerObject;

        if (!obj) return;

        const ctrl = event.ctrlKey || event.metaKey;
        const shift = event.shiftKey;

        if (busy()) {

            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }

        // Normale Klicks und Doppelklicks weiterhin
        // durch die bestehende Ebenenverwaltung behandeln.

        if (!ctrl && !shift) {

            if (selectable(obj)) {
                selectionAnchor = obj;
            }

            return;
        }

        // Modifizierte Klicks nicht an die bisherige
        // Einzelobjektauswahl weitergeben.

        event.preventDefault();
        event.stopImmediatePropagation();

        lastLayerClick = null;
        lastLayerClickTime = 0;

        if (!selectable(obj)) {

            status(
                obj.designerName +
                ": Ebene nicht auswählbar."
            );

            return;
        }

        const order = [...canvas.getObjects()].reverse();

        const current = canvas.getActiveObjects()
            .filter(selectable);

        if (shift) {

            // Shift: zusammenhängenden Bereich auswählen.

            let anchor = selectionAnchor;

            if (
                !order.includes(anchor) ||
                !selectable(anchor)
            ) {

                anchor = current.find(
                    item => order.includes(item)
                ) || obj;

                selectionAnchor = anchor;
            }

            const start = order.indexOf(anchor);
            const end = order.indexOf(obj);

            const range = order.slice(
                Math.min(start, end),
                Math.max(start, end) + 1
            ).filter(selectable);

            // Zugeklappte Gruppen vollstaendig auswaehlen.

            const expanded = new Set(range);

            for (const item of range) {

                const group = getLayerGroup(item);

                if (!group) continue;

                const collapsed = [...list.querySelectorAll(
                    ".layer-group-header"
                )].some(header =>
                    header.dataset.groupId === group.id &&
                    header.querySelector(
                        '[aria-expanded="false"]'
                    )
                );

                if (collapsed) {
                    group.objects.forEach(
                        member => expanded.add(member)
                    );
                }
            }

            // Strg + Shift erweitert die vorhandene Auswahl.

            applySelection(
                ctrl
                    ? [...current, ...expanded]
                    : [...expanded]
            );

        } else if (ctrl) {

            // Strg: Objekt hinzufügen oder entfernen.

            const selected = new Set(current);

            if (selected.has(obj)) {

                selected.delete(obj);

            } else {

                selected.add(obj);
            }

            selectionAnchor = obj;

            applySelection([...selected]);
        }

    }, true);

    // Ungültige Referenzen nach Löschen oder
    // Projektwechsel verwerfen.

    canvas.on("object:removed", event => {

        if (event.target === selectionAnchor) {

            selectionAnchor = null;
        }
    });

    // Auswahlanker bei Escape zurücksetzen.

    document.addEventListener("keydown", event => {

        if (
            event.key === "Escape" &&
            !canvas.getActiveObjects().length
        ) {

            selectionAnchor = null;
        }
    });

    console.log("Ebenen-Mehrfachauswahl bereit.");

})();
