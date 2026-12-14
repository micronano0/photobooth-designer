"use strict";

const FreeformSoftEdgeTransform = (() => {

    const G = FreeformGeometry;
    const M = FreeformSoftEdgeMask;

    const EPSILON = 0.000001;

    function isSupported(obj) {

        return Boolean(
            obj &&
            obj.designerType === "photo" &&
            obj.designerShape === "freeform" &&
            obj.designerFreeformGeometry &&
            obj.designerFreeformSoftEdge &&
            obj.designerFreeformSoftEdge.width > 0
        );
    }

    function getScale(obj) {

        return M.getScale(
            obj.calcTransformMatrix()
        );
    }

    function scaleChanged(before, after) {

        return (
            Math.abs(before.scaleX - after.scaleX) >
                EPSILON ||
            Math.abs(before.scaleY - after.scaleY) >
                EPSILON
        );
    }

    async function prepare(obj) {

        if (!isSupported(obj)) return null;

        const geometry = G.upgradeGeometry(
            obj.designerFreeformGeometry
        );

        const settings = M.getSettings(
            obj.designerFreeformSoftEdge
        );

        const matrix =
            obj.calcTransformMatrix().slice();

        const oldWidth = obj.width;
        const oldHeight = obj.height;

        const originalGeometry =
            JSON.stringify(obj.designerFreeformGeometry);

        const originalSettings =
            JSON.stringify(obj.designerFreeformSoftEdge);

        const originalElement = obj.getElement();

        const scale = M.getScale(matrix);

        const originalMask = G.createMask(
            geometry.points,
            geometry.smoothing,
            G.getPhotoColor(obj)
        );

        const result = await M.create(
            originalMask,
            settings,
            matrix
        );

        const newGeometry = {
            version: 2,
            smoothing: result.smoothing,
            points: result.points
        };

        G.validateGeometry(newGeometry);

        // Mittelpunkt der neuen Maske im
        // Koordinatensystem der alten Maske.

        const localCenter = {
            x: result.x + result.width / 2 -
                oldWidth / 2,

            y: result.y + result.height / 2 -
                oldHeight / 2
        };

        // Mittelpunkt in Vorlagenkoordinaten.

        const center = {
            x: matrix[0] * localCenter.x +
               matrix[2] * localCenter.y +
               matrix[4],

            y: matrix[1] * localCenter.x +
               matrix[3] * localCenter.y +
               matrix[5]
        };

        const image =
            await fabric.FabricImage.fromURL(
                result.canvas.toDataURL("image/png")
            );

        return {
            object: obj,
            element: image.getElement(),
            width: result.width,
            height: result.height,
            geometry: newGeometry,
            settings,
            center,
            matrix,
            scale,
            oldWidth,
            oldHeight,
            originalGeometry,
            originalSettings,
            originalElement
        };
    }

    function isCurrent(prepared) {

        if (!prepared) return false;

        const obj = prepared.object;

        if (!isSupported(obj)) return false;

        if (
            obj.width !== prepared.oldWidth ||
            obj.height !== prepared.oldHeight ||
            obj.getElement() !== prepared.originalElement ||
            JSON.stringify(obj.designerFreeformGeometry) !==
                prepared.originalGeometry ||
            JSON.stringify(obj.designerFreeformSoftEdge) !==
                prepared.originalSettings
        ) {
            return false;
        }

        const matrix = obj.calcTransformMatrix();

        return matrix.every((value, i) =>
            Math.abs(value - prepared.matrix[i]) <= EPSILON
        );
    }

    function commit(prepared) {

        if (!isCurrent(prepared)) {

            throw new Error(
                "Freiform wurde waehrend der Berechnung veraendert."
            );
        }

        const obj = prepared.object;

        // Mittelpunkt in das Koordinatensystem
        // einer eventuell vorhandenen Auswahl umrechnen.

        let center = new fabric.Point(
            prepared.center.x,
            prepared.center.y
        );

        if (obj.group) {

            center = fabric.util.transformPoint(
                center,
                fabric.util.invertTransform(
                    obj.group.calcTransformMatrix()
                )
            );
        }

        obj.setElement(prepared.element);

        obj.set({
            width: prepared.width,
            height: prepared.height,
            cropX: 0,
            cropY: 0,

            designerFreeformGeometry:
                prepared.geometry,

            designerFreeformSoftEdge: {
                ...prepared.settings
            },

            dirty: true
        });

        obj.setPositionByOrigin(
            center,
            "center",
            "center"
        );

        obj.setCoords();

        return obj;
    }

    return Object.freeze({
        isSupported,
        getScale,
        scaleChanged,
        prepare,
        isCurrent,
        commit
    });

})();

