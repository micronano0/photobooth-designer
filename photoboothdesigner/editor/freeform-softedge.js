"use strict";

const FreeformSoftEdge = (() => {

    const VERSION = "0.3.0";

    const MAX_WIDTH = 500;
    const MAX_PIXELS = 64000000;

    const DIRECTIONS = [
        "inside",
        "outside",
        "both"
    ];

    function validateSettings(settings) {

        if (
            !settings ||
            !Number.isInteger(settings.width) ||
            settings.width < 0 ||
            settings.width > MAX_WIDTH ||
            !DIRECTIONS.includes(settings.direction)
        ) {
            throw new Error(
                "Ungueltige Kantenweichheit."
            );
        }

        return true;
    }

    function validateScale(value) {

        if (
            !Number.isFinite(value) ||
            value < 0.001 ||
            value > 1000
        ) {
            throw new Error(
                "Ungueltiger Skalierungsfaktor."
            );
        }

        return value;
    }

    function normalizeSettings(settings) {

        if (settings === undefined) {

            return {
                width: 0,
                direction: "inside"
            };
        }

        validateSettings(settings);

        return {
            width: settings.width,
            direction: settings.direction,
            ...(settings.scaleX !== undefined
                ? {scaleX: validateScale(settings.scaleX)}
                : {}),
            ...(settings.scaleY !== undefined
                ? {scaleY: validateScale(settings.scaleY)}
                : {})
        };
    }

    function validateMask(alpha, width, height) {

        if (
            !(alpha instanceof Uint8Array ||
              alpha instanceof Uint8ClampedArray) ||
            !Number.isInteger(width) ||
            !Number.isInteger(height) ||
            width < 1 ||
            height < 1 ||
            width > 8000 ||
            height > 8000 ||
            width * height > MAX_PIXELS ||
            alpha.length !== width * height
        ) {
            throw new Error(
                "Ungueltige Maskengroesse."
            );
        }
    }

    // Eindimensionale quadratische Distanztransformation.
    // Nur endliche Ausgangswerte werden beruecksichtigt.

    function transformLine(f, d, n, v, z, weight = 1) {

        let k = -1;

        for (let q = 0; q < n; q++) {

            if (!Number.isFinite(f[q])) continue;

            let s = -Infinity;

            while (k >= 0) {

                const p = v[k];

                s = (
                    f[q] - f[p] +
                    weight * (q*q - p*p)
                ) / (2 * weight * (q - p));

                if (s > z[k]) break;

                k--;
            }

            k++;

            v[k] = q;

            z[k] = k === 0
                ? -Infinity
                : s;

            z[k + 1] = Infinity;
        }

        if (k < 0) {

            for (let q = 0; q < n; q++) {
                d[q] = Infinity;
            }

            return;
        }

        k = 0;

        for (let q = 0; q < n; q++) {

            while (z[k + 1] < q) k++;

            const p = v[k];
            const delta = q - p;

            d[q] = weight * delta*delta + f[p];
        }
    }

    // Quadratische euklidische Distanz zu Maskenpixeln.
    // targetInside = true: Abstand zur Innenflaeche.
    // targetInside = false: Abstand zur Aussenflaeche.

    function distanceTransform(
        alpha, width, height, targetInside,
        scaleX = 1, scaleY = 1, reuse = null
    ) {

        validateMask(alpha, width, height);

        validateScale(scaleX);
        validateScale(scaleY);

        const field = reuse || new Float32Array(
            width * height
        );

        if (
            !(field instanceof Float32Array) ||
            field.length !== width * height
        ) {
            throw new Error(
                "Ungueltiges Distanzfeld."
            );
        }

        const length = Math.max(width, height);

        const f = new Float64Array(length);
        const d = new Float64Array(length);
        const v = new Int32Array(length);
        const z = new Float64Array(length + 1);

        // Horizontaler Durchlauf

        for (let y = 0; y < height; y++) {

            const row = y * width;

            for (let x = 0; x < width; x++) {

                const inside = alpha[row + x] >= 128;

                f[x] = inside === targetInside
                    ? 0
                    : Infinity;
            }

            transformLine(f, d, width, v, z, scaleX*scaleX);

            for (let x = 0; x < width; x++) {

                field[row + x] = d[x];
            }
        }

        // Vertikaler Durchlauf

        for (let x = 0; x < width; x++) {

            for (let y = 0; y < height; y++) {

                f[y] = field[y * width + x];
            }

            transformLine(f, d, height, v, z, scaleY*scaleY);

            for (let y = 0; y < height; y++) {

                field[y * width + x] = d[y];
            }
        }

        return field;
    }

    // Weicher S-foermiger Transparenzverlauf.

    function smoothstep(value) {

        const t = Math.max(
            0, Math.min(1, value)
        );

        return t*t*(3 - 2*t);
    }


    // Alpha-Maske mit weichen Konturkanten erstellen.
    // Die Eingabemaske wird nicht veraendert.

    function create(alpha, width, height, settings) {

        validateMask(alpha, width, height);

        const options = normalizeSettings(settings);
        const amount = options.width;

        const scaleX = options.scaleX ?? 1;
        const scaleY = options.scaleY ?? 1;

        const halfPixel =
            Math.min(scaleX, scaleY) / 2;

        // Bei 0 px Originalmaske exakt erhalten.

        if (amount === 0) {

            return {
                x: 0,
                y: 0,
                width,
                height,
                alpha: new Uint8Array(alpha)
            };
        }

        const inner =
            options.direction === "inside"
                ? amount
                : options.direction === "both"
                    ? amount / 2
                    : 0;

        const outer =
            options.direction === "outside"
                ? amount
                : options.direction === "both"
                    ? amount / 2
                    : 0;

        const paddingX = Math.ceil(outer / scaleX);
        const paddingY = Math.ceil(outer / scaleY);

        const resultWidth = width + 2 * paddingX;
        const resultHeight = height + 2 * paddingY;

        // Ein zusaetzlicher transparenter Rand
        // fuer die Distanzberechnung.

        const workWidth = resultWidth + 2;
        const workHeight = resultHeight + 2;

        if (
            workWidth > 8000 ||
            workHeight > 8000 ||
            workWidth * workHeight > MAX_PIXELS
        ) {
            throw new Error(
                "Maske mit weichen Kanten ist zu gross."
            );
        }

        const work = new Uint8Array(
            workWidth * workHeight
        );

        const offsetX = paddingX + 1;
        const offsetY = paddingY + 1;

        for (let y = 0; y < height; y++) {

            work.set(
                alpha.subarray(
                    y * width,
                    (y + 1) * width
                ),
                (y + offsetY) * workWidth + offsetX
            );
        }

        const result = new Uint8Array(
            resultWidth * resultHeight
        );

        // Positive Distanz innerhalb der Kontur,
        // negative Distanz ausserhalb.
        //
        // Korrektur um einen halben Pixel,
        // da die EDT Pixelmittelpunkte verwendet.

        function writePixels(field, inside) {

            for (let y = 0; y < resultHeight; y++) {

                for (let x = 0; x < resultWidth; x++) {

                    const index =
                        (y + 1) * workWidth + x + 1;

                    const original = work[index];

                    if ((original >= 128) !== inside) {
                        continue;
                    }

                    let distance;

                    // Antialiasing der Originalmaske
                    // fuer teilweise bedeckte Randpixel.

                    if (original > 0 && original < 255) {

                        distance = (original / 255 - 0.5) *
                            (2 * halfPixel);

                    } else {

                        distance = Math.max(
                            0,
                            Math.sqrt(field[index]) - halfPixel
                        );

                        if (!inside) {
                            distance = -distance;
                        }
                    }

                    let value = smoothstep(
                        (distance + outer) / amount
                    );

                    // Einseitige Uebergaenge duerfen
                    // die jeweils andere Seite nicht
                    // ungewollt veraendern.

                    if (outer === 0) {

                        value = Math.min(
                            value,
                            original / 255
                        );
                    }

                    if (inner === 0) {

                        value = Math.max(
                            value,
                            original / 255
                        );
                    }

                    result[y * resultWidth + x] =
                        Math.round(value * 255);
                }
            }
        }

        // Gemeinsames Distanzfeld wiederverwenden.

        const field = new Float32Array(
            workWidth * workHeight
        );

        writePixels(
            distanceTransform(
                work,
                workWidth,
                workHeight,
                false,
                scaleX,
                scaleY,
                field
            ),
            true
        );

        writePixels(
            distanceTransform(
                work,
                workWidth,
                workHeight,
                true,
                scaleX,
                scaleY,
                field
            ),
            false
        );

        return {
            x: -paddingX,
            y: -paddingY,
            width: resultWidth,
            height: resultHeight,
            alpha: result
        };
    }

    return Object.freeze({
        VERSION,
        MAX_WIDTH,
        MAX_PIXELS,
        validateSettings,
        normalizeSettings,
        validateMask,
        distanceTransform,
        smoothstep,
        create
    });

})();

if (
    typeof module !== "undefined" &&
    module.exports
) {
    module.exports = FreeformSoftEdge;
}
