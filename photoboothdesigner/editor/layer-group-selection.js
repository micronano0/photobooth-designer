"use strict";

(function () {

    canvas.on("mouse:down:before", ({e}) => {

        if (!e || groupActionBusy()) return;

        if (e.button !== undefined && e.button !== 0) {
            return;
        }

        // Normale Mehrfachauswahl unverändert lassen.

        if (
            e.shiftKey ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey
        ) return;

        if (
            canvas.isDrawingMode ||
            canvas._currentTransform ||
            canvas.skipTargetFind
        ) return;

        const info = canvas.findTarget(e);
        const target = info.target;
        const active = canvas.getActiveObject();

        if (!target) return;

        // Bestehende Transformationsgriffe respektieren.

        if (active?.getActiveControl()) return;

        // Bereits aktive Mehrfachauswahl beibehalten.

        if (
            target === active &&
            canvas.getActiveObjects().length > 1
        ) return;

        // Bereits einzeln ausgewähltes Gruppenmitglied
        // unabhängig von seiner Gruppe bearbeiten.

        if (
            target === active &&
            canvas.getActiveObjects().length === 1
        ) return;

        if (!target.designerGroupId) return;

        const group = getLayerGroup(target);

        if (!group) return;

        const members = group.objects.filter(obj =>
            obj.visible &&
            !obj.designerLocked &&
            obj.selectable !== false
        );

        if (!members.length) return;

        const blocked =
            members.length !== group.objects.length;

        if (blocked) {

            canvas.discardActiveObject();

            backgroundSelected = false;

            restoreSelection(members);

            // Auch bei nur einem sichtbaren Mitglied
            // keine Transformation durch diesen Mausklick.

            canvas._targetInfo = {
                ...info,
                target: undefined,
                container: undefined,
                subTargets: [],
                currentTarget: undefined,
                currentContainer: undefined,
                currentSubTargets: []
            };

            status(
                group.name +
                ": Mitglieder gesperrt oder ausgeblendet."
            );

            return;
        }

        if (members.length < 2) return;

        canvas.discardActiveObject();

        backgroundSelected = false;

        restoreSelection(members);

        updateAlignmentButtons();

        // Zielobjekt-Cache nach Auswahlwechsel erneuern.

        canvas._targetInfo = undefined;

        const updated = canvas.findTarget(e);

        canvas._targetInfo = {
            ...updated,
            target: canvas.getActiveObject(),
            subTargets: []
        };

        canvas.requestRenderAll();

        status(
            group.name + ": " +
            members.length + " Objekte ausgewählt."
        );

    });

    console.log("Automatische Gruppenauswahl bereit.");

})();
