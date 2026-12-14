"use strict";

const FreeformSoftEdgeEvents = (() => {

    const C = FreeformSoftEdgeController;

    let pending = null;
    let processing = false;
    let installed = false;

    function isPending() {
        return pending !== null || processing;
    }

    function beforeTransform(event) {

        if (processing || storageBusy || historyBusy) {
            return;
        }

        pending = null;

        const obj = event.transform?.target;

        if (!obj ||
            obj.group ||
            obj.designerLocked) {
            return;
        }

        const objects = canvas.getActiveObjects();

        try {

            const snapshot = objects.length > 1
                ? C.captureGroup(obj)
                : C.capture(obj);

            if (!snapshot) return;

            recordHistory();

            pending = snapshot;

        } catch (error) {

            console.error(error);

            status(
                "Transformation konnte nicht vorbereitet werden: " +
                error.message
            );
        }
    }

    async function modified(event) {

        if (processing ||
            !pending ||
            pending.object !== event.target) {
            return;
        }

        const snapshot = pending;

        processing = true;

        try {

            if (snapshot.group) {
                const changed = await C.refreshGroup(snapshot);

                if (changed) {

                    const members = snapshot.members.map(
                        entry => entry.object
                    );

                    canvas.discardActiveObject();

                    const selection = new fabric.ActiveSelection(
                        members,
                        { canvas }
                    );

                    canvas.setActiveObject(selection);
                    selection.setCoords();

                    updateProperties();
                    updateLayers();
                    canvas.requestRenderAll();
                }
            } else {
                await C.refresh(snapshot);
            }

        } catch (error) {

            pending = null;
            processing = false;

            return;

        } finally {

            pending = null;
            processing = false;
        }

        recordHistory();
        scheduleAutoSave();
    }

    function mouseUp() {

        if (processing || !pending) return;

        modified({
            target: pending.object
        }).catch(error => {

            console.error(error);

            status(
                "Transformationsfehler: " +
                error.message
            );
        });
    }

    function install() {

        if (installed) return;

        canvas.on("before:transform", beforeTransform);

        canvas.on("object:modified", event => {

            modified(event).catch(error => {

                console.error(error);

                status(
                    "Transformationsfehler: " +
                    error.message
                );
            });
        });

        canvas.on("mouse:up", mouseUp);

        installed = true;
    }

    return Object.freeze({
        install,
        isPending
    });

})();
