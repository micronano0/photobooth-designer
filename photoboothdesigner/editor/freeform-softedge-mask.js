"use strict";

const FreeformSoftEdgeMask = (() => {

    const S = FreeformSoftEdge;

    function getScale(matrix) {

        if (
            !Array.isArray(matrix) ||
            matrix.length !== 6 ||
            !matrix.every(Number.isFinite)
        ) {
            throw new Error(
                "Ungueltige Objekttransformation."
            );
        }

        const [a,b,c,d] = matrix;

        const scaleX = Math.hypot(a,b);
        const scaleY = Math.hypot(c,d);

        if (
            scaleX < 0.001 ||
            scaleY < 0.001 ||
            scaleX > 1000 ||
            scaleY > 1000
        ) {
            throw new Error(
                "Ungueltige Objektskalierung."
            );
        }

        const dot =
            (a*c+b*d)/(scaleX*scaleY);

        if (Math.abs(dot)>1e-6) {

            throw new Error(
                "Kantenweichheit bei gescherten " +
                "Objekten wird nicht unterstuetzt."
            );
        }

        return {scaleX,scaleY};
    }

    function getSettings(settings) {

        const options =
            S.normalizeSettings(settings);

        return {
            width: options.width,
            direction: options.direction
        };
    }

    function readAlpha(canvas) {

        const ctx = canvas.getContext("2d");

        const image = ctx.getImageData(
            0,0,canvas.width,canvas.height
        );

        const alpha = new Uint8Array(
            canvas.width*canvas.height
        );

        for(let i=0;i<alpha.length;i++) {

            alpha[i] = image.data[i*4+3];
        }

        return alpha;
    }

    function createCanvas(result, color = "#9b69cf") {

        const rgb = new fabric.Color(
            FreeformGeometry.normalizeColor(color)
        ).getSource();

        const canvas =
            document.createElement("canvas");

        canvas.width = result.width;
        canvas.height = result.height;

        const ctx = canvas.getContext("2d");

        const image = ctx.createImageData(
            result.width,result.height
        );

        for(let i=0;i<result.alpha.length;i++) {

            image.data[i*4]   = rgb[0];
            image.data[i*4+1] = rgb[1];
            image.data[i*4+2] = rgb[2];
            image.data[i*4+3] = result.alpha[i];
        }

        ctx.putImageData(image,0,0);

        return canvas;
    }

    async function create(
        mask,
        settings,
        matrix = [1,0,0,1,0,0]
    ) {

        const options = getSettings(settings);

        // Originalmaske bei 0 px exakt erhalten.

        if (options.width === 0) {

            return mask;
        }

        const scale = getScale(matrix);

        const alpha = readAlpha(mask.canvas);

        const result =
            await FreeformSoftEdgeClient.create(
                alpha,
                mask.width,
                mask.height,
                {
                    ...options,
                    ...scale
                }
            );

        // Geometrie relativ zur erweiterten
        // Maskenflaeche verschieben.
        // Bezier-Griffe bleiben unveraendert.

        const points = mask.points.map(p=>({

            ...FreeformGeometry.copyPoint(p),

            x: p.x-result.x,
            y: p.y-result.y

        }));

        return {

            ...mask,

            x: mask.x+result.x,
            y: mask.y+result.y,

            width: result.width,
            height: result.height,

            points,

            canvas: createCanvas(result, mask.color)
        };
    }

    return Object.freeze({
        getScale,
        getSettings,
        readAlpha,
        createCanvas,
        create
    });

})();
