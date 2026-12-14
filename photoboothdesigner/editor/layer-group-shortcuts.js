"use strict";

(function () {

    function selectedGroupId() {

        const objects = canvas.getActiveObjects();

        if (!objects.length) return null;

        const id = objects[0].designerGroupId;

        if (!id) return null;

        return objects.every(
            obj => obj.designerGroupId === id
        ) ? id : null;
    }

    function updateGroupActions() {

        $("groupLayers").disabled =
            !canGroupLayers() ||
            hasDistributedLayerGroups(canvas.getObjects());

        $("ungroupLayers").disabled =
            !selectedGroupId();
    }

    $("groupLayers").onclick = () => {

        if (groupActionBusy()) return;

        closeInterfaceMenus();

        groupSelectedLayers();

        updateGroupActions();
    };

    $("ungroupLayers").onclick = () => {

        if (groupActionBusy()) return;

        const id = selectedGroupId();

        if (!id) return;

        closeInterfaceMenus();

        ungroupLayers(id);

        updateGroupActions();
    };

    const originalUpdateLayers = updateLayers;

    updateLayers = function (...args) {

        const result = originalUpdateLayers.apply(this, args);

        updateGroupActions();

        return result;
    };

    for (const event of [
        "selection:created",
        "selection:updated",
        "selection:cleared",
        "object:added",
        "object:removed"
    ]) {
        canvas.on(event, updateGroupActions);
    }

    updateGroupActions();

    console.log("Gruppentastatursteuerung bereit.");

})();
