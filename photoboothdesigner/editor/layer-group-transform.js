"use strict";

(function () {

    const originalUniformScaling = canvas.uniformScaling;
    const originalUniScaleKey = canvas.uniScaleKey;

    const savedStates = new WeakMap();

    let previousSelection = null;

    function restoreTransformSettings() {

        canvas.uniformScaling = originalUniformScaling;
        canvas.uniScaleKey = originalUniScaleKey;

        if (!previousSelection) return;

        const saved = savedStates.get(previousSelection);

        if (saved) {

            previousSelection.set(saved.properties);

            previousSelection.setControlsVisibility(
                saved.controls
            );

            savedStates.delete(previousSelection);
        }

        previousSelection = null;
    }

    function updateGroupTransformSettings() {

        restoreTransformSettings();

        const active = canvas.getActiveObject();
        const objects = canvas.getActiveObjects();

        if (!active || objects.length < 2) return;

        const softEdgeScalingBlocked = objects.some(obj =>
            obj.designerFreeformGeometry &&
            Number(obj.designerFreeformSoftEdge?.width) > 0
        );

        if (!softEdgeScalingBlocked &&
            !objects.some(obj => obj.designerGroupId)) {
            return;
        }

        const groups = getLayerGroups().filter(group =>
            group.objects.some(obj => objects.includes(obj))
        );

        const blocked = groups.some(group =>
            group.objects.some(obj =>
                !obj.visible || obj.designerLocked
            )
        );

        const properties = {};

        for (const key of [
            "lockScalingFlip",
            "lockMovementX",
            "lockMovementY",
            "lockScalingX",
            "lockScalingY",
            "lockRotation",
            "lockSkewingX",
            "lockSkewingY"
        ]) {
            properties[key] = active[key];
        }

        const controls = {};

        for (const key of Object.keys(active.controls)) {
            controls[key] = active.isControlVisible(key);
        }

        savedStates.set(active, {
            properties,
            controls
        });

        previousSelection = active;

        canvas.uniformScaling = true;
        canvas.uniScaleKey = null;

        active.set({
            lockScalingFlip: true,
            lockSkewingX: true,
            lockSkewingY: true,
            lockMovementX: blocked,
            lockMovementY: blocked,
            lockScalingX: blocked,
            lockScalingY: blocked,
            lockRotation: blocked
        });

        active.setControlsVisibility({
            ml: false,
            mr: false,
            mt: false,
            mb: false,
            tl: !blocked,
            tr: !blocked,
            bl: !blocked,
            br: !blocked,
            mtr: !blocked,
            mtrBottom: !blocked
        });

        active.setCoords();

        canvas.requestRenderAll();

        if (blocked) {
            status(
                "Gruppentransformation gesperrt: " +
                "Mitglieder sind gesperrt oder ausgeblendet."
            );
        }
    }

    [
        "selection:created",
        "selection:updated",
        "selection:cleared"
    ].forEach(event => {

        canvas.on(event, updateGroupTransformSettings);
    });

    const originalUpdateLayers = updateLayers;

    updateLayers = function (...args) {

        const result = originalUpdateLayers.apply(this, args);

        updateGroupTransformSettings();

        return result;
    };

    updateGroupTransformSettings();

    console.log("Gruppentransformation bereit.");

})();
