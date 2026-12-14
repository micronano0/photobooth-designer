"use strict";

function overlayRegionContour(
    queue, area, width, height, pixels, threshold
) {
    const edges = [];

    function transparent(x, y) {
        return x >= 0 && y >= 0 &&
            x < width && y < height &&
            pixels[(y * width + x) * 4 + 3] < threshold;
    }

    for (let i = 0; i < area; i++) {
        const index = queue[i];
        const x = index % width;
        const y = Math.floor(index / width);

        if (!transparent(x, y - 1)) {
            edges.push(x, y, x + 1, y);
        }

        if (!transparent(x + 1, y)) {
            edges.push(x + 1, y, x + 1, y + 1);
        }

        if (!transparent(x, y + 1)) {
            edges.push(x + 1, y + 1, x, y + 1);
        }

        if (!transparent(x - 1, y)) {
            edges.push(x, y + 1, x, y);
        }
    }

    return edges;
}

function analyzeTransparentRegions(
    imageElement,
    {
        alphaThreshold = 128,
        minAreaPercent = 0.5,
        overlap = 5,
        ignoreEdge = true
    } = {}
) {
    const width =
        imageElement.naturalWidth || imageElement.width;

    const height =
        imageElement.naturalHeight || imageElement.height;

    const total = width * height;

    const surface = document.createElement("canvas");

    surface.width = width;
    surface.height = height;

    const ctx = surface.getContext("2d", {
        willReadFrequently: true
    });

    ctx.drawImage(imageElement, 0, 0);

    const pixels = ctx.getImageData(
        0, 0, width, height
    ).data;

    const mask = new Uint8Array(total);
    const queue = new Int32Array(total);

    for (let i = 0; i < total; i++) {
        mask[i] = pixels[i * 4 + 3] < alphaThreshold
            ? 1 : 0;
    }

    const minimumArea = Math.max(
        1, total * minAreaPercent / 100
    );

    const regions = [];

    let regionId = 0;

    for (let start = 0; start < total; start++) {

        if (mask[start] !== 1) continue;

        regionId++;

        let head = 0;
        let tail = 0;

        let minX = width;
        let minY = height;
        let maxX = 0;
        let maxY = 0;

        let sumX = 0;
        let sumY = 0;

        let touchesEdge = false;

        queue[tail++] = start;
        mask[start] = 0;

        function enqueue(index) {
            if (mask[index] !== 1) return;

            mask[index] = 0;
            queue[tail++] = index;
        }

        while (head < tail) {

            const index = queue[head++];

            const x = index % width;
            const y = Math.floor(index / width);

            minX = Math.min(minX, x);
            minY = Math.min(minY, y);

            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);

            sumX += x;
            sumY += y;

            if (
                x === 0 || y === 0 ||
                x === width - 1 ||
                y === height - 1
            ) {
                touchesEdge = true;
            }

            if (x > 0) enqueue(index - 1);
            if (x < width - 1) enqueue(index + 1);

            if (y > 0) enqueue(index - width);
            if (y < height - 1) enqueue(index + width);
        }

        const area = tail;

        if ((ignoreEdge && touchesEdge) || area < minimumArea) {
            continue;
        }

        const region = {
            regionId,
            x: minX,
            y: minY,
            width: maxX - minX + 1,
            height: maxY - minY + 1,
            centerX: sumX / area,
            centerY: sumY / area,
            area,
            areaPercent: area / total * 100
        };

        const geometry = classifyOverlayShape(
            queue, area, width, region, overlap
        );

        regions.push({
            ...region,
            ...geometry,
            contour: overlayRegionContour(
                queue, area, width, height,
                pixels, alphaThreshold
            )
        });
    }

    regions.sort((a, b) =>
        a.centerX - b.centerX ||
        a.centerY - b.centerY
    );

    surface.width = 0;
    surface.height = 0;

    return {
        canvasWidth: width,
        canvasHeight: height,
        alphaThreshold,
        minAreaPercent,
        overlap,
        ignoreEdge,
        regions
    };
}

function analyzeOverlay(options = {}) {

    const image = findAnalysisOverlay();

    if (!image) {
        status("Bitte eine Overlay-Grafik auswählen.");
        return null;
    }

    const start = performance.now();

    const element = image.getElement();

    let result;

    if (
        image.width === designWidth &&
        image.height === designHeight &&
        image.scaleX === 1 &&
        image.scaleY === 1
    ) {
        // Originalgroesse: bisheriges Verhalten beibehalten.
        result = analyzeTransparentRegions(element, options);
    } else {
        // Skalierte Grafik in Vorlagenkoordinaten analysieren.
        const surface = document.createElement("canvas");

        surface.width = designWidth;
        surface.height = designHeight;

        try {
            const ctx = surface.getContext("2d");

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";

            ctx.drawImage(
                element,
                0, 0,
                designWidth, designHeight
            );

            result = analyzeTransparentRegions(
                surface, options
            );
        } finally {
            surface.width = 0;
            surface.height = 0;
        }
    }

    result.durationMs = Math.round(
        performance.now() - start
    );

    console.log("Overlay-Analyse:", result);

    console.table(result.regions.map((r, i) => ({
        Nr: i + 1,
        Form: r.shape,
        Winkel: r.angle,
        Rahmenbreite: r.frameWidth,
        Rahmenhoehe: r.frameHeight,
        Rechteckigkeit: r.rectangularity?.toFixed(3),
        X: r.x,
        Y: r.y,
        Breite: r.width,
        Hoehe: r.height,
        Pixel: r.area,
        Prozent: r.areaPercent.toFixed(2)
    })));

    status(
        result.regions.length +
        " transparente Bereiche erkannt | " +
        result.durationMs + " ms"
    );

    return result;
}

console.log("Overlay-Analyse v0.8.6 bereit");
