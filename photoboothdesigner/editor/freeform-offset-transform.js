"use strict";

const FreeformOffsetTransform = (() => {

    const G = FreeformGeometry;

    function create(matrix, width, height) {

        if (
            !Array.isArray(matrix) ||
            matrix.length !== 6 ||
            !matrix.every(Number.isFinite) ||
            !Number.isFinite(width) ||
            !Number.isFinite(height) ||
            width <= 0 ||
            height <= 0
        ) {

            throw new Error(
                "Ungueltige Objekttransformation."
            );
        }

        const [a,b,c,d] = matrix;

        const determinant = a*d-b*c;

        if (
            !Number.isFinite(determinant) ||
            Math.abs(determinant) < 1e-10
        ) {

            throw new Error(
                "Objekttransformation nicht umkehrbar."
            );
        }

        const cx = width/2;
        const cy = height/2;

        function forwardVector(p) {

            return {
                x: a*p.x+c*p.y,
                y: b*p.x+d*p.y
            };
        }

        function inverseVector(p) {

            return {
                x: (d*p.x-c*p.y)/determinant,
                y: (-b*p.x+a*p.y)/determinant
            };
        }

        function forwardPoint(p) {

            return forwardVector({
                x: p.x-cx,
                y: p.y-cy
            });
        }

        function inversePoint(p) {

            const result = inverseVector(p);

            return {
                x: result.x+cx,
                y: result.y+cy
            };
        }

        function transformGeometry(
            geometry,
            pointTransform,
            vectorTransform
        ) {

            const input =
                G.upgradeGeometry(geometry);

            const result = {
                version: 2,
                smoothing: input.smoothing,

                points: input.points.map(p => {

                    const next = {
                        ...G.copyPoint(p),
                        ...pointTransform(p)
                    };

                    if (p.handleIn !== undefined) {

                        next.handleIn =
                            vectorTransform(p.handleIn);
                    }

                    if (p.handleOut !== undefined) {

                        next.handleOut =
                            vectorTransform(p.handleOut);
                    }

                    return next;
                })
            };

            G.validateGeometry(result);

            return result;
        }

        function toWorker(geometry) {

            return transformGeometry(
                geometry,
                forwardPoint,
                forwardVector
            );
        }

        function fromWorker(geometry) {

            return transformGeometry(
                geometry,
                inversePoint,
                inverseVector
            );
        }

        function validateResult(geometry) {

            G.validateGeometry(geometry);

            const box = G.curveBounds(
                geometry.points,
                geometry.smoothing
            );

            const w =
                Math.ceil(box.x+box.width) -
                Math.floor(box.x);

            const h =
                Math.ceil(box.y+box.height) -
                Math.floor(box.y);

            if (
                w < 1 || h < 1 ||
                w > 8000 || h > 8000 ||
                w*h > 64000000
            ) {

                throw new Error(
                    "Die neue Kontur ueberschreitet " +
                    "die zulaessige Maskengroesse."
                );
            }

            return true;
        }

        return Object.freeze({
            toWorker,
            fromWorker,
            forwardPoint,
            inversePoint,
            forwardVector,
            inverseVector,
            validateResult
        });
    }

    return Object.freeze({
        create
    });

})();
