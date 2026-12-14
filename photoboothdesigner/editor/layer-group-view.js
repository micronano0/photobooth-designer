"use strict";

(function () {

    const list = $("layers");
    const collapsedGroups = new Set();

    function makeButton(symbol, title, action) {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "layer-icon";
        button.textContent = symbol;
        button.title = title;

        button.onclick = event => {

            event.preventDefault();
            event.stopPropagation();

            if (!groupActionBusy()) action();
        };

        return button;
    }

    function selectGroup(group) {

        const objects = group.objects.filter(obj =>
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false
        );

        if (!objects.length) {
            status("Keine auswählbaren Gruppenmitglieder.");
            return;
        }

        canvas.discardActiveObject();

        backgroundSelected = false;

        restoreSelection(objects);
        updateAlignmentButtons();

        status(
            group.name + ": " +
            objects.length + " Objekte ausgewählt."
        );
    }

    function createGroupHeader(group, continued) {

        const header = document.createElement("div");

        header.className = "layer-group-header";
        header.dataset.groupId = group.id;

        const collapsed = collapsedGroups.has(group.id);

        const toggle = makeButton(
            collapsed ? "▸" : "▾",
            collapsed ? "Gruppe aufklappen" : "Gruppe zuklappen",
            () => {

                if (collapsedGroups.has(group.id)) {
                    collapsedGroups.delete(group.id);
                } else {
                    collapsedGroups.add(group.id);
                }

                updateLayers();
            }
        );

        toggle.setAttribute(
            "aria-expanded", String(!collapsed)
        );

        const name = document.createElement("button");

        name.type = "button";
        name.className = "layer-group-name";

        name.textContent =
            (collapsed ? "📁 " : "📂 ") +
            group.name +
            " (" + group.objects.length + ")" +
            (continued ? " ↳" : "");

        name.title =
            group.name +
            " – Strg: Mehrfachauswahl" +
            " – Shift: Bereichsauswahl" +
            " – Doppelklick zum Umbenennen";

        const selected = canvas.getActiveObjects();

        const selectable = group.objects.filter(obj =>
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false
        );

        name.classList.toggle(
            "selected",
            selectable.length > 0 &&
            selectable.every(obj => selected.includes(obj))
        );

        name.onclick = () => {

            if (groupActionBusy()) return;

            if (!selectable.length ||
                !selectable.every(obj =>
                    canvas.getActiveObjects().includes(obj)
                ) ||
                canvas.getActiveObjects().length !==
                    selectable.length) {

                selectGroup(group);
            }
        };

        name.ondblclick = event => {

            event.preventDefault();

            if (
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
            ) return;

            if (groupActionBusy()) return;

            const value = prompt(
                "Gruppenname:", group.name
            );

            if (value !== null) {
                renameLayerGroup(group.id, value);
            }
        };

        const allVisible = group.objects.every(
            obj => obj.visible
        );

        const anyVisible = group.objects.some(
            obj => obj.visible
        );

        const allLocked = group.objects.every(
            obj => obj.designerLocked
        );

        const anyLocked = group.objects.some(
            obj => obj.designerLocked
        );

        const visibility = makeButton(
            allVisible ? "👁" : anyVisible ? "◐" : "—",
            anyVisible
                ? "Gruppe ausblenden"
                : "Gruppe einblenden",
            () => setLayerStates(
                group.objects,
                "visibility",
                !anyVisible
            )
        );

        const lock = makeButton(
            allLocked ? "🔒" : anyLocked ? "◐" : "🔓",
            allLocked
                ? "Gruppe entsperren"
                : "Gruppe sperren",
            () => setLayerStates(
                group.objects,
                "lock",
                !allLocked
            )
        );

        lock.classList.toggle("layer-locked", allLocked);

        const grip = document.createElement("button");

        grip.type = "button";
        grip.className = "layer-grip layer-group-grip";
        grip.textContent = "⠿";
        grip.title = "Gesamte Gruppe verschieben";

        grip.setAttribute(
            "aria-label",
            "Gruppe verschieben: " + group.name
        );

        grip.addEventListener("pointerdown", event => {

            if (groupActionBusy()) return;

            const current = findLayerGroup(group.id);

            if (!current) return;

            const selected = new Set(
                canvas.getActiveObjects()
            );

            const completeGroups = getLayerGroups().filter(
                item => item.objects.every(
                    obj => selected.has(obj)
                )
            );

            let items = current.objects;

            if (completeGroups.some(
                item => item.id === current.id
            )) {

                items = completeGroups.flatMap(
                    item => item.objects
                );
            }

            startLayerDrag(
                event,
                current.objects[0],
                header,
                grip,
                items
            );
        });

        header.append(
            grip, toggle, name, visibility, lock
        );

        return header;
    }

    function renderGroupHeaders() {

        if (inlineRenameActive || layerDragActive) return;

        list.querySelectorAll(".layer-group-header")
            .forEach(header => header.remove());

        const groups = new Map(
            getLayerGroups().map(group => [group.id, group])
        );

        const rows = [...list.querySelectorAll(".layer-entry")];

        const seen = new Set();

        let previousGroup = null;

        for (const row of rows) {

            const obj = row.layerObject;

            const group = groups.get(obj?.designerGroupId);

            row.classList.toggle(
                "layer-group-child", !!group
            );

            row.classList.toggle(
                "layer-group-collapsed",
                !!group && collapsedGroups.has(group.id)
            );

            if (!group) {

                previousGroup = null;
                continue;
            }

            if (previousGroup !== group.id) {

                const header = createGroupHeader(
                    group, seen.has(group.id)
                );

                list.insertBefore(header, row);

                seen.add(group.id);
            }

            previousGroup = group.id;
        }
    }

    const originalUpdateLayers = updateLayers;

    updateLayers = function (...args) {

        const result = originalUpdateLayers.apply(this, args);

        renderGroupHeaders();

        return result;
    };

    let pending = false;

    function scheduleGroupView() {

        if (pending) return;

        pending = true;

        requestAnimationFrame(() => {

            pending = false;
            renderGroupHeaders();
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
        canvas.on(event, scheduleGroupView);
    });

    renderGroupHeaders();

    console.log("Hierarchische Ebenenliste bereit.");

})();
