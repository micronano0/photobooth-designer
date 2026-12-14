"use strict";

importScripts(
    "vendor/clipper.js?v=6.4.2",
    "freeform-geometry.js?v=126.45.7c.1a",
    "freeform-offset.js?v=126.45.7c.1a"
);

self.onmessage = function(event) {

    const request = event.data || {};
    const id = request.id;

    const started = performance.now();

    try {

        if (request.type === "ping") {

            self.postMessage({
                id,
                type: "ready",
                version: FreeformOffset.VERSION
            });

            return;
        }

        if (request.type !== "offset") {

            throw new Error(
                "Unbekannter Worker-Auftrag."
            );
        }

        const geometry =
            FreeformOffset.offsetGeometry(
                request.geometry,
                request.delta,
                request.options || {}
            );

        self.postMessage({
            id,
            type: "result",
            geometry,
            delta: request.delta,
            duration:
                performance.now() - started,
            originalCount:
                request.geometry.points.length,
            resultCount:
                geometry.points.length
        });

    } catch (error) {

        self.postMessage({
            id,
            type: "error",
            message: error instanceof Error
                ? error.message
                : String(error)
        });
    }
};
