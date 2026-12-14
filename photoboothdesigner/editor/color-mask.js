"use strict";

// Farbmasken fuer die Bildbearbeitung

const ColorMask = (() => {

    function create(image, colors, tolerance, allAreas) {

        const {width, height, data} = image;
        const count = width * height;

        const mask = new Uint8Array(count);

        const distance =
            Math.sqrt(3 * 255 * 255) *
            Math.max(0, Math.min(100, tolerance)) / 100;

        const limit = distance * distance;

        if (!colors.length) return mask;

        const visited = new Uint8Array(count);
        const queue = new Uint32Array(count);

        for (const color of colors) {

            function matches(index) {

                const p = index * 4;

                if (!data[p + 3]) return false;

                const r = data[p] - color.r;
                const g = data[p + 1] - color.g;
                const b = data[p + 2] - color.b;

                return r*r + g*g + b*b <= limit;
            }

            if (allAreas) {

                for (let i = 0; i < count; i++) {
                    if (matches(i)) mask[i] = 255;
                }

                continue;
            }

            visited.fill(0);

            let head = 0;
            let tail = 0;

            function add(index) {

                if (visited[index]) return;

                visited[index] = 1;

                if (!matches(index)) return;

                mask[index] = 255;
                queue[tail++] = index;
            }

            const seeds = color.seeds || [
                {x: color.x, y: color.y}
            ];

            for (const seed of seeds) {

                if (
                    seed.x >= 0 && seed.x < width &&
                    seed.y >= 0 && seed.y < height
                ) {
                    add(seed.y * width + seed.x);
                }
            }

            while (head < tail) {

                const index = queue[head++];
                const x = index % width;

                if (x > 0) add(index - 1);

                if (x < width - 1) add(index + 1);

                if (index >= width) {
                    add(index - width);
                }

                if (index < count - width) {
                    add(index + width);
                }
            }
        }

        return mask;
    }

    // Separabler Weichzeichner mit linearer Laufzeit.
    function soften(mask, width, height, radius) {

        radius = Math.max(0, Math.min(30, Math.round(radius)));

        if (!radius) return mask;

        const temp = new Float32Array(mask.length);
        const result = new Uint8Array(mask.length);

        const size = radius * 2 + 1;

        const clamp = (v, max) =>
            Math.max(0, Math.min(max, v));

        // Horizontaler Durchlauf
        for (let y = 0; y < height; y++) {

            const row = y * width;
            let sum = 0;

            for (let k = -radius; k <= radius; k++) {
                sum += mask[row + clamp(k, width - 1)];
            }

            for (let x = 0; x < width; x++) {

                temp[row + x] = sum / size;

                sum += mask[
                    row + clamp(x + radius + 1, width - 1)
                ];

                sum -= mask[
                    row + clamp(x - radius, width - 1)
                ];
            }
        }

        // Vertikaler Durchlauf
        for (let x = 0; x < width; x++) {

            let sum = 0;

            for (let k = -radius; k <= radius; k++) {
                sum += temp[clamp(k, height - 1) * width + x];
            }

            for (let y = 0; y < height; y++) {

                result[y * width + x] =
                    Math.round(sum / size);

                sum += temp[
                    clamp(y + radius + 1, height - 1) *
                    width + x
                ];

                sum -= temp[
                    clamp(y - radius, height - 1) *
                    width + x
                ];
            }
        }

        return result;
    }

    function apply(image, mask, strength = 100) {

        const result = new ImageData(
            new Uint8ClampedArray(image.data),
            image.width,
            image.height
        );

        const amount =
            Math.max(0, Math.min(100, strength)) / 100;

        for (let i = 0; i < mask.length; i++) {

            if (!mask[i]) continue;

            const alpha = i * 4 + 3;

            result.data[alpha] = Math.round(
                image.data[alpha] *
                (1 - mask[i] / 255 * amount)
            );
        }

        return result;
    }

    // Zusammenhaengende Freiform-Flaechen erkennen.

    function components(mask, width, height, combined = false) {

        if (mask.length !== width * height) {
            throw new Error("Ungueltige Maskengroesse.");
        }

        const visited = new Uint8Array(mask.length);
        const queue = new Uint32Array(mask.length);
        const regions = [];

        function createRegion(indices) {

            let minX = width;
            let minY = height;
            let maxX = -1;
            let maxY = -1;

            for (const index of indices) {

                const x = index % width;
                const y = Math.floor(index / width);

                minX = Math.min(minX, x);
                minY = Math.min(minY, y);
                maxX = Math.max(maxX, x);
                maxY = Math.max(maxY, y);
            }

            const w = maxX - minX + 1;
            const h = maxY - minY + 1;

            const alpha = new Uint8Array(w * h);

            for (const index of indices) {

                const x = index % width - minX;
                const y = Math.floor(index / width) - minY;

                alpha[y * w + x] = mask[index];
            }

            return {
                x: minX,
                y: minY,
                width: w,
                height: h,
                area: indices.length,
                alpha
            };
        }

        if (combined) {

            let count = 0;

            for (let i = 0; i < mask.length; i++) {
                if (mask[i]) queue[count++] = i;
            }

            if (!count) return [];

            return [
                createRegion(queue.subarray(0, count))
            ];
        }

        for (let start = 0; start < mask.length; start++) {

            if (!mask[start] || visited[start]) continue;

            let head = 0;
            let tail = 0;

            function add(index) {

                if (visited[index] || !mask[index]) return;

                visited[index] = 1;
                queue[tail++] = index;
            }

            add(start);

            while (head < tail) {

                const index = queue[head++];
                const x = index % width;

                if (x > 0) add(index - 1);

                if (x < width - 1) add(index + 1);

                if (index >= width) {
                    add(index - width);
                }

                if (index < mask.length - width) {
                    add(index + width);
                }
            }

            regions.push(
                createRegion(queue.subarray(0, tail))
            );
        }

        regions.sort(
            (a, b) => a.y - b.y || a.x - b.x
        );

        return regions;
    }

    return {create, apply, soften, components};

})();

console.log("Farbmasken bereit.");
