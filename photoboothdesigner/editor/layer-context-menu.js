"use strict";

(function () {

    const list = $("layers");

    const menu = document.createElement("div");

    menu.id = "layerContextMenu";
    menu.className = "layer-context-menu";
    menu.hidden = true;

    document.body.appendChild(menu);

    let targetObject = null;
    let targetGroupId = null;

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

    function closeMenu() {

        menu.hidden = true;
        targetObject = null;
        targetGroupId = null;
    }

    function selectObject(obj) {

        if (!canvas.getObjects().includes(obj)) return false;

        if (obj.designerLocked || !obj.visible) return false;

        canvas.discardActiveObject();

        backgroundSelected = false;

        canvas.setActiveObject(obj);
        canvas.requestRenderAll();

        updateProperties();
        updateLayers();
        updateAlignmentButtons();

        return true;
    }

    function getContextOrderItems(obj) {

        return obj.designerGroupId
            ? [obj]
            : getLayerMoveObjects(obj);
    }

    function moveLayer(obj, direction) {

        moveSelectedLayers(
            getContextOrderItems(obj),
            direction
        );
    }

    function renameLayer(obj) {

        const row = [...list.querySelectorAll(".layer-entry")]
            .find(row => row.layerObject === obj);

        const button = row?.querySelector(".layer-row");

        if (button) {
            startInlineRename(obj, button);
        }
    }


    function canFitObject(obj) {

        return obj &&
               obj.visible &&
               !obj.designerLocked &&
               obj.selectable !== false &&
               ["image", "photo"].includes(obj.designerType);
    }

    async function fitObjectToCanvas(obj, mode) {

        if (!canFitObject(obj)) return;

        if (!["stretch", "contain", "cover"].includes(mode)) {
            return;
        }

        if (!selectObject(obj)) return;

        const width = Number(obj.width);
        const height = Number(obj.height);

        if (!Number.isFinite(width) ||
            !Number.isFinite(height) ||
            width <= 0 || height <= 0) {

            status("Ungültige Objektabmessungen.");
            return;
        }

        const snapshot =
            FreeformSoftEdgeController.capture(obj);

        recordHistory();

        const sx = designWidth / width;
        const sy = designHeight / height;

        let scaleX = sx;
        let scaleY = sy;

        if (mode === "contain") {
            scaleX = scaleY = Math.min(sx, sy);
        }

        if (mode === "cover") {
            scaleX = scaleY = Math.max(sx, sy);
        }

        obj.set({
            angle: 0,
            skewX: 0,
            skewY: 0,
            scaleX: scaleX,
            scaleY: scaleY
        });

        obj.setPositionByOrigin(
            new fabric.Point(
                designWidth / 2,
                designHeight / 2
            ),
            "center",
            "center"
        );

        obj.setCoords();

        if (obj.designerType === "photo") {
            obj.designerFrameMode = "manual";
        }

        if (snapshot) {

            try {
                await FreeformSoftEdgeController.refresh(snapshot);
            } catch (error) {
                clearGuides();
                return;
            }
        }

        clearGuides();

        canvas.requestRenderAll();

        updateProperties();
        updateLayers();
        updateAlignmentButtons();

        recordHistory();
        scheduleAutoSave();

        const labels = {
            stretch: "Auf Vorlagengröße gebracht",
            contain: "Proportional eingepasst",
            cover: "Proportional ausgefüllt"
        };

        status(
            labels[mode] + ": " +
            obj.designerName + " | " +
            Math.round(obj.getScaledWidth()) + " × " +
            Math.round(obj.getScaledHeight()) + " px"
        );
    }

    function separator() {

        menu.appendChild(document.createElement("hr"));
    }

    function addItem(
        symbol,
        label,
        action,
        disabled = false,
        danger = false
    ) {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "layer-context-item";
        button.disabled = disabled;

        if (danger) {
            button.classList.add("context-danger");
        }

        const icon = document.createElement("span");

        icon.className = "context-item-icon";
        icon.textContent = symbol;

        const text = document.createElement("span");

        text.textContent = label;

        button.append(icon, text);

        button.onclick = async () => {

            const obj = targetObject;
            const groupId = targetGroupId;

            closeMenu();

            if (busy()) return;

            if (groupId) {
                if (!findLayerGroup(groupId)) return;
            } else if (
                !obj ||
                !canvas.getObjects().includes(obj)
            ) return;

            try {

                await action(groupId || obj);

            } catch (error) {

                console.error(error);

                status(
                    "Ebenenaktion fehlgeschlagen: " +
                    error.message
                );
            }
        };

        menu.appendChild(button);
    }

    function openMenu(event, obj) {

        if (busy()) return;

        closeInterfaceMenus();
        closeMenu();

        targetObject = obj;

        menu.replaceChildren();

        const heading = document.createElement("div");

        heading.className = "layer-context-heading";
        const items = getLayerMoveObjects(obj);
        const multiple = items.length > 1;

        heading.textContent = multiple
            ? items.length + " Ebenen ausgewählt"
            : obj.designerName;

        heading.title = multiple
            ? items.map(item => item.designerName).join(", ")
            : obj.designerName;

        menu.appendChild(heading);

        if (multiple && canGroupLayers()) {

            separator();

            addItem(
                "📁",
                "Ausgewählte Ebenen gruppieren",
                () => groupSelectedLayers()
            );
        }

        if (multiple && items.every(
            item => item.designerType === "photo"
        )) {

            separator();

            addItem(
                "⊕",
                "Fotoformen zusammenführen",
                () => PhotoUnion.merge(items),
                !PhotoUnion.canMerge(items)
            );
        }

        const locked = !!obj.designerLocked;
        const hidden = !obj.visible;

        const canMove = direction =>
            layerOrderChanged(
                calculateLayerOrder(
                    getContextOrderItems(obj),
                    direction
                )
            );

        separator();

        addItem(
            "✎",
            "Umbenennen",
            renameLayer,
            multiple
        );

        addItem(
            "▣",
            "Duplizieren",
            async obj => {

                if (selectObject(obj)) {
                    await duplicatePhoto();
                }
            },
            locked || hidden || multiple
        );



        separator();

        addItem(
            "↔",
            "Horizontal spiegeln",
            () => mirrorObjects("x", items),
            !canMirrorObjects(items)
        );

        addItem(
            "↕",
            "Vertikal spiegeln",
            () => mirrorObjects("y", items),
            !canMirrorObjects(items)
        );


        if (
            obj.designerType === "photo"
        ) {

            separator();

            addItem(
                "✎",
                "Kontur bearbeiten …",
                obj => FreeformEditing.open(obj),
                multiple || !FreeformEditing.canEdit(obj)
            );
        }

        if (obj.designerType === "image") {

            separator();

            addItem(
                "♢",
                "Farbe freistellen …",
                obj => openColorSelection(obj),
                locked || hidden || multiple
            );
        }

        if (["image", "photo"].includes(obj.designerType)) {

            separator();

            const fitDisabled =
                multiple || !canFitObject(obj);

            addItem(
                "▣",
                "Auf Vorlagengröße bringen",
                obj => fitObjectToCanvas(obj, "stretch"),
                fitDisabled
            );

            addItem(
                "⊡",
                "Proportional einpassen",
                obj => fitObjectToCanvas(obj, "contain"),
                fitDisabled
            );

            addItem(
                "⛶",
                "Proportional ausfüllen",
                obj => fitObjectToCanvas(obj, "cover"),
                fitDisabled
            );
        }

        separator();

        addItem(
            "⤒",
            "Ganz nach vorne",
            obj => moveLayer(obj, "front"),
            !canMove("front")
        );

        addItem(
            "↑",
            "Eine Ebene nach vorne",
            obj => moveLayer(obj, "forward"),
            !canMove("forward")
        );

        addItem(
            "↓",
            "Eine Ebene nach hinten",
            obj => moveLayer(obj, "backward"),
            !canMove("backward")
        );

        addItem(
            "⤓",
            "Ganz nach hinten",
            obj => moveLayer(obj, "back"),
            !canMove("back")
        );

        separator();

        if (multiple) {

            addItem(
                "—",
                "Ausgewählte ausblenden",
                () => setLayerStates(
                    items, "visibility", false
                )
            );

            addItem(
                "🔒",
                "Ausgewählte sperren",
                () => setLayerStates(
                    items, "lock", true
                )
            );

        } else {

            addItem(
                hidden ? "◉" : "—",
                hidden ? "Einblenden" : "Ausblenden",
                obj => toggleLayerState(
                    obj, "visibility"
                )
            );

            addItem(
                locked ? "🔓" : "🔒",
                locked ? "Entsperren" : "Sperren",
                obj => toggleLayerState(
                    obj, "lock"
                )
            );
        }

        separator();

        addItem(
            "◉",
            "Alle Ebenen einblenden",
            () => setLayerStates(
                canvas.getObjects(),
                "visibility",
                true
            ),
            !canvas.getObjects().some(
                item => !item.visible
            )
        );

        addItem(
            "🔓",
            "Alle Ebenen entsperren",
            () => setLayerStates(
                canvas.getObjects(),
                "lock",
                false
            ),
            !canvas.getObjects().some(
                item => item.designerLocked
            )
        );

        separator();

        addItem(
            "✕",
            "Löschen",
            obj => {

                if (selectObject(obj)) {
                    removePhoto();
                }
            },
            locked || hidden || multiple,
            true
        );

        positionMenu(event);
    }

    function openGroupMenu(event, id) {

        if (busy()) return;

        const group = findLayerGroup(id);

        if (!group) return;

        closeInterfaceMenus();
        closeMenu();

        targetGroupId = id;

        menu.replaceChildren();

        const heading = document.createElement("div");

        heading.className = "layer-context-heading";
        heading.textContent =
            group.name + " (" + group.objects.length + ")";

        heading.title = group.name;

        menu.appendChild(heading);

        const editable = canEditLayerGroup(group);

        separator();

        addItem(
            "↔",
            "Gruppe horizontal spiegeln",
            () => mirrorObjects("x", group.objects),
            !editable || !canMirrorObjects(group.objects)
        );

        addItem(
            "↕",
            "Gruppe vertikal spiegeln",
            () => mirrorObjects("y", group.objects),
            !editable || !canMirrorObjects(group.objects)
        );


        if (isLayerGroupDistributed(group.id)) {

            separator();

            addItem(
                "⊞",
                "Gruppenmitglieder zusammenführen",
                consolidateLayerGroup
            );
        }

        separator();

        addItem(
            "✎",
            "Gruppe umbenennen",
            promptLayerGroupRename
        );

        addItem(
            "▣",
            "Gruppe duplizieren",
            duplicateLayerGroup,
            !editable
        );

        addItem(
            "⊞",
            "Gruppierung aufheben",
            ungroupLayers
        );

        separator();

        for (const [symbol, label, direction] of [
            ["⤒", "Ganz nach vorne", "front"],
            ["↑", "Eine Ebene nach vorne", "forward"],
            ["↓", "Eine Ebene nach hinten", "backward"],
            ["⤓", "Ganz nach hinten", "back"]
        ]) {

            addItem(
                symbol,
                label,
                id => moveLayerGroup(id, direction),
                !layerOrderChanged(
                    calculateLayerOrder(
                        group.objects, direction, true
                    )
                )
            );
        }

        separator();

        addItem(
            "◉",
            "Gruppe einblenden",
            () => setLayerStates(
                group.objects, "visibility", true
            ),
            group.objects.every(obj => obj.visible)
        );

        addItem(
            "—",
            "Gruppe ausblenden",
            () => setLayerStates(
                group.objects, "visibility", false
            ),
            group.objects.every(obj => !obj.visible)
        );

        addItem(
            "🔒",
            "Gruppe sperren",
            () => setLayerStates(
                group.objects, "lock", true
            ),
            group.objects.every(obj => obj.designerLocked)
        );

        addItem(
            "🔓",
            "Gruppe entsperren",
            () => setLayerStates(
                group.objects, "lock", false
            ),
            group.objects.every(obj => !obj.designerLocked)
        );

        separator();

        addItem(
            "✕",
            "Gruppe löschen",
            deleteLayerGroup,
            !editable,
            true
        );

        positionMenu(event);
    }

    function positionMenu(event) {

        menu.style.left = "0px";
        menu.style.top = "0px";

        menu.hidden = false;

        const rect = menu.getBoundingClientRect();

        const x = Math.max(
            8,
            Math.min(
                event.clientX,
                window.innerWidth - rect.width - 8
            )
        );

        const y = Math.max(
            8,
            Math.min(
                event.clientY,
                window.innerHeight - rect.height - 8
            )
        );

        menu.style.left = x + "px";
        menu.style.top = y + "px";
    }

    // Event-Delegation: funktioniert auch nach updateLayers().

    list.addEventListener("contextmenu", event => {

        const header = event.target.closest(
            ".layer-group-header"
        );

        if (header?.dataset.groupId) {

            event.preventDefault();

            openGroupMenu(
                event, header.dataset.groupId
            );

            return;
        }

        const row = event.target.closest(".layer-entry");

        if (!row?.layerObject) return;

        if (event.target.closest("input")) return;

        event.preventDefault();

        openMenu(event, row.layerObject);
    });

    // Klick außerhalb des Menüs.

    document.addEventListener("pointerdown", event => {

        if (!menu.hidden && !menu.contains(event.target)) {
            closeMenu();
        }

    }, true);

    // Escape schließt nur das Kontextmenü.

    document.addEventListener("keydown", event => {

        if (menu.hidden) return;

        if (event.key === "Escape") {

            event.preventDefault();
            event.stopImmediatePropagation();

            closeMenu();
        }

    }, true);

    // Kontextmenü bei Größenänderung oder Scrollen schließen.

    window.addEventListener("resize", closeMenu);
    list.addEventListener("scroll", closeMenu);

    canvas.on("object:removed", closeMenu);

    console.log("Ebenen-Kontextmenue bereit.");

})();
