"use strict";

const FreeformSoftEdgeController = (() => {

    const T = FreeformSoftEdgeTransform;

    let running = false;

    const properties = [
        "left",
        "top",
        "width",
        "height",
        "scaleX",
        "scaleY",
        "angle",
        "skewX",
        "skewY",
        "flipX",
        "flipY",
        "originX",
        "originY",
        "cropX",
        "cropY",
        "designerFrameMode"
    ];

    function capture(obj) {

        if (!T.isSupported(obj)) return null;

        const values = {};

        for (const key of properties) {
            values[key] = obj[key];
        }

        return {
            object: obj,
            values,
            scale: T.getScale(obj),
            element: obj.getElement(),

            geometry: JSON.parse(
                JSON.stringify(
                    obj.designerFreeformGeometry
                )
            ),

            settings: {
                ...obj.designerFreeformSoftEdge
            }
        };
    }

    function restore(snapshot) {

        const obj = snapshot.object;

        if (obj.getElement() !== snapshot.element) {
            obj.setElement(snapshot.element);
        }

        obj.set({
            ...snapshot.values,

            designerFreeformGeometry:
                JSON.parse(
                    JSON.stringify(snapshot.geometry)
                ),

            designerFreeformSoftEdge: {
                ...snapshot.settings
            },

            dirty: true
        });

        obj.setCoords();
    }

    async function refresh(snapshot) {

        if (!snapshot) return false;

        if (running || storageBusy || historyBusy) {
            return false;
        }

        const obj = snapshot.object;

        if (!canvas.getObjects().includes(obj)) {
            return false;
        }

        if (obj.group) {

            throw new Error(
                "Mehrfachauswahl wird noch nicht unterstuetzt."
            );
        }

        running = true;
        storageBusy = true;

        const wasInert = document.body.inert;

        const hadBusyClass =
            document.body.classList.contains(
                "history-busy"
            );

        document.body.inert = true;
        document.body.classList.add("history-busy");

        try {

            const scale = T.getScale(obj);

            if (!T.scaleChanged(snapshot.scale,scale)) {
                return false;
            }

            status("Kantenweichheit wird angepasst ...");

            const prepared = await T.prepare(obj);

            if (!canvas.getObjects().includes(obj)) {

                throw new Error(
                    "Freiform ist nicht mehr vorhanden."
                );
            }

            T.commit(prepared);

            status(
                "Kantenweichheit angepasst: " +
                obj.designerName
            );

            return true;

        } catch (error) {

            let rollbackError = null;

            if (canvas.getObjects().includes(obj)) {
                try {
                    restore(snapshot);
                } catch (restoreError) {
                    rollbackError = restoreError;
                    console.error(restoreError);
                }
            }

            console.error(error);

            if (rollbackError) {

                if (typeof autoSaveRecoveryBlocked !== "undefined") {
                    autoSaveRecoveryBlocked = true;
                }

                if (typeof storageTimer !== "undefined") {
                    clearTimeout(storageTimer);
                }

                if (typeof historyTimer !== "undefined") {
                    clearTimeout(historyTimer);
                }

                status(
                    "Ruecksetzung fehlgeschlagen: " +
                    rollbackError.message
                );
            } else {
                status(
                    "Groessenaenderung verworfen: " +
                    error.message
                );
            }

            throw error;

        } finally {

            running = false;
            storageBusy = false;

            document.body.inert = wasInert;

            if (!hadBusyClass) {
                document.body.classList.remove(
                    "history-busy"
                );
            }

            canvas.requestRenderAll();

            updateProperties();
            updateLayers();
        }
    }


    function captureGroup(selection) {

        if (!selection ||
            typeof selection.getObjects !== "function") {
            return null;
        }

        const members = selection.getObjects().slice();

        if (members.length < 2) return null;

        const softEdges = members
            .filter(obj => T.isSupported(obj))
            .map(obj => capture(obj));

        if (!softEdges.length) return null;

        function captureValues(obj) {

            const values = {};

            for (const key of properties) {
                values[key] = obj[key];
            }

            return { object: obj, values };
        }

        return {
            object: selection,
            group: true,
            selection: captureValues(selection),
            members: members.map(captureValues),
            softEdges
        };
    }

    async function refreshGroup(snapshot) {

        if (!snapshot) return false;

        if (running || storageBusy || historyBusy) {
            throw new Error(
                "Gruppentransformation momentan nicht moeglich."
            );
        }

        const selection = snapshot.object;

        running = true;
        storageBusy = true;

        const wasInert = document.body.inert;

        const hadBusyClass =
            document.body.classList.contains("history-busy");

        document.body.inert = true;
        document.body.classList.add("history-busy");

        function checkSelection() {

            const members = selection.getObjects();

            if (
                canvas.getActiveObject() !== selection ||
                members.length !== snapshot.members.length ||
                snapshot.members.some(entry =>
                    !members.includes(entry.object) ||
                    !canvas.getObjects().includes(entry.object) ||
                    entry.object.group !== selection
                )
            ) {
                throw new Error(
                    "Mehrfachauswahl wurde veraendert."
                );
            }
        }

        try {

            checkSelection();

            const changed = snapshot.softEdges.filter(entry =>
                T.scaleChanged(
                    entry.scale,
                    T.getScale(entry.object)
                )
            );

            if (!changed.length) return false;

            status(
                "Kantenweichheit der Auswahl wird angepasst ..."
            );

            const prepared = [];

            for (const entry of changed) {

                const result = await T.prepare(entry.object);

                if (!result) {
                    throw new Error(
                        "Maskenberechnung fehlgeschlagen."
                    );
                }

                prepared.push(result);

                checkSelection();
            }

            if (!prepared.every(result => T.isCurrent(result))) {
                throw new Error(
                    "Freiformen wurden zwischenzeitlich veraendert."
                );
            }

            for (const result of prepared) {
                T.commit(result);
            }

            selection.set("dirty", true);
            selection.setCoords();

            status(
                "Kantenweichheit angepasst: " +
                prepared.length + " Freiformen"
            );

            return true;

        } catch (error) {

            let rollbackError = null;

            function attempt(fn) {
                try {
                    fn();
                } catch (err) {
                    rollbackError = err;
                    console.error(err);
                }
            }

            attempt(checkSelection);

            attempt(() => {
                selection.set(snapshot.selection.values);
            });

            for (const entry of snapshot.members) {

                attempt(() => {

                    if (!canvas.getObjects().includes(entry.object)) {
                        throw new Error("Objekt fehlt.");
                    }

                    entry.object.set({
                        ...entry.values,
                        dirty: true
                    });

                    entry.object.setCoords();
                });
            }

            for (const entry of snapshot.softEdges) {
                attempt(() => restore(entry));
            }

            attempt(() => {
                selection.set("dirty", true);
                selection.setCoords();
            });

            console.error(error);

            if (rollbackError) {

                autoSaveRecoveryBlocked = true;

                clearTimeout(storageTimer);
                clearTimeout(historyTimer);

                status(
                    "Gruppenruecksetzung fehlgeschlagen: " +
                    rollbackError.message
                );

            } else {

                status(
                    "Gruppentransformation verworfen: " +
                    error.message
                );
            }

            throw error;

        } finally {

            running = false;
            storageBusy = false;

            document.body.inert = wasInert;

            if (!hadBusyClass) {
                document.body.classList.remove("history-busy");
            }

            canvas.requestRenderAll();

            updateProperties();
            updateLayers();
        }
    }

    function isBusy() {
        return running;
    }

    return Object.freeze({
        capture,
        restore,
        refresh,
        captureGroup,
        refreshGroup,
        isBusy
    });

})();
