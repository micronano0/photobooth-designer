"use strict";

importScripts(
    "freeform-geometry.js?v=126.45.6b.5a"
);

self.onmessage = function(event) {

    const request = event.data || {};
    const id = request.id;

    const started = performance.now();

    try {

        if (request.type === "ping") {

            self.postMessage({
                id,
                type: "ready"
            });

            return;
        }

        if (request.type !== "simplify") {

            throw new Error(
                "Unbekannter Worker-Auftrag."
            );
        }

        const result =
            FreeformGeometry.simplifyContour(
                request.geometry,
                request.strength,
                request.options || {}
            );

        self.postMessage({
            id,
            type: "result",
            geometry: result,
            duration: performance.now() - started,
            originalCount: request.geometry.points.length,
            resultCount: result.points.length
        });

    } catch (error) {

        self.postMessage({
            id,
            type: "error",
            message: error.message || String(error)
        });
    }
};
