"use strict";

const FreeformGeometry = (() => {

    const MAX_POINTS = 4096;

    function distance(a, b) {
        return Math.hypot(
            a.x - b.x,
            a.y - b.y
        );
    }

    function clean(points, minDistance = 1) {

        if (!Array.isArray(points)) {
            throw new Error("Ungueltige Konturdaten.");
        }

        const result = [];

        for (const point of points) {

            if (!point ||
                !Number.isFinite(point.x) ||
                !Number.isFinite(point.y)) {
                throw new Error("Ungueltiger Konturpunkt.");
            }

            const p = {
                x: point.x,
                y: point.y
            };

            if (!result.length ||
                distance(result[result.length - 1], p)
                    >= minDistance) {
                result.push(p);
            }
        }

        if (result.length > 1 &&
            distance(result[0], result[result.length - 1])
                < minDistance) {
            result.pop();
        }

        return result;
    }

    function segmentDistance(p, a, b) {

        const dx = b.x - a.x;
        const dy = b.y - a.y;

        const length = dx * dx + dy * dy;

        if (!length) return distance(p, a);

        const t = Math.max(0, Math.min(1,
            ((p.x - a.x) * dx +
             (p.y - a.y) * dy) / length
        ));

        return Math.hypot(
            p.x - (a.x + t * dx),
            p.y - (a.y + t * dy)
        );
    }

    // Ramer-Douglas-Peucker:
    // Unnoetige Zwischenpunkte entfernen.

    function simplifyOpen(points, tolerance) {

        if (points.length <= 2) {
            return points.slice();
        }

        const keep = new Uint8Array(points.length);

        keep[0] = 1;
        keep[points.length - 1] = 1;

        const stack = [[0, points.length - 1]];

        while (stack.length) {

            const [first, last] = stack.pop();

            let maxDistance = tolerance;
            let index = -1;

            for (let i = first + 1; i < last; i++) {

                const d = segmentDistance(
                    points[i],
                    points[first],
                    points[last]
                );

                if (d > maxDistance) {
                    maxDistance = d;
                    index = i;
                }
            }

            if (index >= 0) {

                keep[index] = 1;

                stack.push(
                    [first, index],
                    [index, last]
                );
            }
        }

        return points.filter((p, i) => keep[i]);
    }

    function simplify(points, tolerance = 3) {

        const input = clean(points);

        if (input.length <= 3) return input;

        tolerance = Math.max(0, tolerance);

        // Geschlossene Kontur an einem entfernten
        // Punkt teilen, damit der Anfang erhalten bleibt.

        let split = 1;
        let maximum = 0;

        for (let i = 1; i < input.length; i++) {

            const d = distance(input[0], input[i]);

            if (d > maximum) {
                maximum = d;
                split = i;
            }
        }

        const first = simplifyOpen(
            input.slice(0, split + 1),
            tolerance
        );

        const second = simplifyOpen(
            [...input.slice(split), input[0]],
            tolerance
        );

        const result = [
            ...first.slice(0, -1),
            ...second.slice(0, -1)
        ];

        return result.length >= 3
            ? result
            : input;
    }

    function area(points) {

        let result = 0;

        for (let i = 0; i < points.length; i++) {

            const a = points[i];
            const b = points[(i + 1) % points.length];

            result += a.x * b.y - b.x * a.y;
        }

        return result / 2;
    }

    function bounds(points) {

        if (!points.length) {
            throw new Error("Kontur ist leer.");
        }

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;

        for (const p of points) {

            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
        }

        return {
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY
        };
    }

    function validate(points) {

        if (!Array.isArray(points) ||
            points.length < 3 ||
            points.length > MAX_POINTS) {

            throw new Error(
                "Eine Kontur benoetigt 3 bis " +
                MAX_POINTS + " Punkte."
            );
        }

        for (const p of points) {

            if (!p ||
                !Number.isFinite(p.x) ||
                !Number.isFinite(p.y)) {

                throw new Error(
                    "Ungueltige Punktkoordinaten."
                );
            }
        }

        const box = bounds(points);

        if (box.width < 2 ||
            box.height < 2 ||
            Math.abs(area(points)) < 4) {

            throw new Error("Konturflaeche zu klein.");
        }

        return true;
    }

    const POINT_MODES = [
        "auto",
        "corner",
        "smooth",
        "symmetric"
    ];

    const COORDINATE_LIMIT = 16000;
    const HANDLE_LIMIT = 32000;

    function copyPoint(p) {

        const result = {
            x: p.x,
            y: p.y
        };

        if (p.mode !== undefined) {
            result.mode = p.mode;
        }

        if (p.protected !== undefined) {
            result.protected = p.protected;
        }

        if (p.handleIn !== undefined) {
            result.handleIn = {
                x: p.handleIn.x,
                y: p.handleIn.y
            };
        }

        if (p.handleOut !== undefined) {
            result.handleOut = {
                x: p.handleOut.x,
                y: p.handleOut.y
            };
        }

        return result;
    }

    function validVector(v, limit) {

        return !!(
            v &&
            typeof v === "object" &&
            !Array.isArray(v) &&
            Number.isFinite(v.x) &&
            Number.isFinite(v.y) &&
            Math.abs(v.x) <= limit &&
            Math.abs(v.y) <= limit
        );
    }

    function validateGeometry(geometry) {

        if (
            !geometry ||
            typeof geometry !== "object" ||
            Array.isArray(geometry) ||
            ![1, 2].includes(geometry.version)
        ) {
            throw new Error(
                "Unbekannte Freiform-Geometrieversion."
            );
        }

        if (
            !Number.isFinite(geometry.smoothing) ||
            geometry.smoothing < 0 ||
            geometry.smoothing > 1
        ) {
            throw new Error("Ungueltige Kurvenglaettung.");
        }

        validate(geometry.points);

        for (const point of geometry.points) {

            if (!validVector(point, COORDINATE_LIMIT)) {
                throw new Error(
                    "Ungueltige Ankerkoordinaten."
                );
            }

            if (
                point.protected !== undefined &&
                typeof point.protected !== "boolean"
            ) {
                throw new Error(
                    "Ungueltiger Ankerpunktschutz."
                );
            }

            if (geometry.version === 1) {

                if (point.protected !== undefined) {
                    throw new Error(
                        "Ankerpunktschutz erfordert Version 2."
                    );
                }

                if (
                    point.mode !== undefined ||
                    point.handleIn !== undefined ||
                    point.handleOut !== undefined
                ) {
                    throw new Error(
                        "Kontrollgriffe erfordern Version 2."
                    );
                }

                continue;
            }

            if (!POINT_MODES.includes(point.mode)) {
                throw new Error(
                    "Unbekannter Ankerpunktmodus."
                );
            }

            if (point.mode === "auto") {

                if (
                    point.handleIn !== undefined ||
                    point.handleOut !== undefined
                ) {
                    throw new Error(
                        "Auto-Punkte besitzen keine manuellen Griffe."
                    );
                }

                continue;
            }

            if (
                !validVector(point.handleIn, HANDLE_LIMIT) ||
                !validVector(point.handleOut, HANDLE_LIMIT)
            ) {
                throw new Error(
                    "Ungueltige Bezier-Kontrollgriffe."
                );
            }

            const a = point.handleIn;
            const b = point.handleOut;

            if (point.mode === "symmetric") {

                if (Math.hypot(
                    a.x + b.x,
                    a.y + b.y
                ) > 1e-6) {
                    throw new Error(
                        "Unsymmetrische Kontrollgriffe."
                    );
                }
            }

            if (point.mode === "smooth") {

                const la = Math.hypot(a.x, a.y);
                const lb = Math.hypot(b.x, b.y);

                if (la > 1e-9 && lb > 1e-9) {

                    const cross =
                        (a.x*b.y - a.y*b.x) / (la*lb);

                    const dot =
                        (a.x*b.x + a.y*b.y) / (la*lb);

                    if (
                        Math.abs(cross) > 1e-6 ||
                        dot > 0
                    ) {
                        throw new Error(
                            "Ungueltige Tangentenrichtung."
                        );
                    }
                }
            }
        }

        return true;
    }

    function upgradeGeometry(geometry) {

        validateGeometry(geometry);

        return {
            version: 2,
            smoothing: geometry.smoothing,

            points: geometry.points.map(p =>
                geometry.version === 1
                    ? {
                        x: p.x,
                        y: p.y,
                        mode: "auto"
                    }
                    : copyPoint(p)
            )
        };
    }

    function getHandles(points, index, smoothing = 0) {

        const n = points.length;
        const p = points[index];

        if (!p) {
            throw new Error("Ankerpunkt fehlt.");
        }

        if (p.mode && p.mode !== "auto") {

            return {
                handleIn: {...p.handleIn},
                handleOut: {...p.handleOut}
            };
        }

        const previous =
            points[(index - 1 + n) % n];

        const next =
            points[(index + 1) % n];

        const factor =
            Math.max(0, Math.min(1, smoothing)) / 6;

        const x = (next.x - previous.x) * factor;
        const y = (next.y - previous.y) * factor;

        return {
            handleIn: {x: -x, y: -y},
            handleOut: {x, y}
        };
    }

    function setPointMode(
        points, index, mode, smoothing = 0
    ) {

        if (!POINT_MODES.includes(mode)) {
            throw new Error("Unbekannter Punktmodus.");
        }

        const result = points.map(copyPoint);
        const p = result[index];

        if (!p) {
            throw new Error("Ankerpunkt fehlt.");
        }

        if (mode === "auto") {

            p.mode = "auto";

            delete p.handleIn;
            delete p.handleOut;

            return result;
        }

        const handles =
            getHandles(points, index, smoothing);

        let a = handles.handleIn;
        let b = handles.handleOut;

        const la = Math.hypot(a.x, a.y);
        const lb = Math.hypot(b.x, b.y);

        if (mode === "smooth" || mode === "symmetric") {

            let direction;

            if (lb > 1e-9) {

                direction = {
                    x: b.x / lb,
                    y: b.y / lb
                };

            } else if (la > 1e-9) {

                direction = {
                    x: -a.x / la,
                    y: -a.y / la
                };

            } else {

                const n = points.length;

                const previous =
                    points[(index - 1 + n) % n];

                const next =
                    points[(index + 1) % n];

                const dx = next.x - previous.x;
                const dy = next.y - previous.y;

                const length = Math.hypot(dx, dy);

                direction = length > 1e-9
                    ? {x: dx / length, y: dy / length}
                    : {x: 1, y: 0};
            }

            const lengthIn = mode === "symmetric"
                ? Math.max(la, lb)
                : la;

            const lengthOut = mode === "symmetric"
                ? Math.max(la, lb)
                : lb;

            a = {
                x: -direction.x * lengthIn,
                y: -direction.y * lengthIn
            };

            b = {
                x: direction.x * lengthOut,
                y: direction.y * lengthOut
            };
        }

        p.mode = mode;
        p.handleIn = a;
        p.handleOut = b;

        return result;
    }

    function moveHandle(
        points, index, handle, vector, smoothing = 0
    ) {

        if (
            !["handleIn", "handleOut"].includes(handle) ||
            !validVector(vector, HANDLE_LIMIT)
        ) {
            throw new Error("Ungueltiger Kontrollgriff.");
        }

        const original = points[index];

        if (!original) {
            throw new Error("Ankerpunkt fehlt.");
        }

        const mode =
            !original.mode || original.mode === "auto"
                ? "corner"
                : original.mode;

        const result =
            setPointMode(points, index, mode, smoothing);

        const p = result[index];

        const opposite = handle === "handleIn"
            ? "handleOut"
            : "handleIn";

        const oppositeLength = Math.hypot(
            p[opposite].x,
            p[opposite].y
        );

        p[handle] = {
            x: vector.x,
            y: vector.y
        };

        if (mode === "symmetric") {

            p[opposite] = {
                x: -vector.x,
                y: -vector.y
            };

        } else if (mode === "smooth") {

            const length =
                Math.hypot(vector.x, vector.y);

            if (length > 1e-9) {

                p[opposite] = {
                    x: -vector.x / length * oppositeLength,
                    y: -vector.y / length * oppositeLength
                };
            }
        }

        return result;
    }

    function splitSegment(points, index, t, smoothing = 0) {

        validateGeometry({
            version: 2,
            smoothing,
            points
        });

        if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= points.length ||
            !Number.isFinite(t) ||
            t <= 0 ||
            t >= 1 ||
            points.length >= MAX_POINTS
        ) {
            throw new Error(
                "Ungueltige Kurventeilung."
            );
        }

        const n = points.length;
        const j = (index + 1) % n;

        const a = points[index];
        const d = points[j];

        const ha = getHandles(
            points, index, smoothing
        );

        const hd = getHandles(
            points, j, smoothing
        );

        function add(p, v) {
            return {
                x: p.x + v.x,
                y: p.y + v.y
            };
        }

        function subtract(p, q) {
            return {
                x: p.x - q.x,
                y: p.y - q.y
            };
        }

        function lerp(p, q, t) {
            return {
                x: p.x + (q.x - p.x) * t,
                y: p.y + (q.y - p.y) * t
            };
        }

        function zero(v) {
            return v.x === 0 && v.y === 0;
        }

        const result = points.map(copyPoint);

        // Beide Nachbarpunkte fixieren, damit
        // andere Segmente unveraendert bleiben.

        result[index] = {
            ...copyPoint(a),
            mode: "corner",
            handleIn: {...ha.handleIn},
            handleOut: {...ha.handleOut}
        };

        result[j] = {
            ...copyPoint(d),
            mode: "corner",
            handleIn: {...hd.handleIn},
            handleOut: {...hd.handleOut}
        };

        let inserted;

        if (
            zero(ha.handleOut) &&
            zero(hd.handleIn)
        ) {

            // Gerades Segment bleibt gerade.

            const m = lerp(a, d, t);

            inserted = {
                ...m,
                mode: "corner",
                handleIn: {x: 0, y: 0},
                handleOut: {x: 0, y: 0}
            };

        } else {

            // Kubische Bezierkurve:
            // De-Casteljau-Unterteilung.

            const b = add(a, ha.handleOut);
            const c = add(d, hd.handleIn);

            const ab = lerp(a, b, t);
            const bc = lerp(b, c, t);
            const cd = lerp(c, d, t);

            const abc = lerp(ab, bc, t);
            const bcd = lerp(bc, cd, t);

            const m = lerp(abc, bcd, t);

            result[index].handleOut =
                subtract(ab, a);

            result[j].handleIn =
                subtract(cd, d);

            inserted = {
                ...m,
                mode: "smooth",
                handleIn: subtract(abc, m),
                handleOut: subtract(bcd, m)
            };
        }

        inserted.protected = false;

        result.splice(index + 1, 0, inserted);

        validateGeometry({
            version: 2,
            smoothing,
            points: result
        });

        return result;
    }

    // Tatsaechliche Glaettung der Ankerpositionen.
    // Unabhaengig von der Bezier-Kurvenglaettung.

    function isPointProtected(point) {

        return point.protected === true;
    }

    function setPointProtection(points, index, enabled) {

        if (
            !Number.isInteger(index) ||
            index < 0 ||
            index >= points.length ||
            typeof enabled !== "boolean"
        ) {
            throw new Error(
                "Ungueltiger Ankerpunktschutz."
            );
        }

        const result = points.map(copyPoint);

        result[index].protected = enabled;

        return result;
    }

    function setContourProtection(points, mode) {

        if (!["all", "none", "manual"].includes(mode)) {
            throw new Error(
                "Unbekannter Schutzmodus."
            );
        }

        return points.map(p => ({

            ...copyPoint(p),

            protected:
                mode === "all" ||
                (
                    mode === "manual" &&
                    !!p.mode &&
                    p.mode !== "auto"
                )
        }));
    }

    function smoothContour(geometry, strength = 0.5, options = {}) {

        validateGeometry(geometry);

        if (
            !Number.isFinite(strength) ||
            strength < 0 ||
            strength > 1
        ) {
            throw new Error(
                "Ungueltige Konturglaettungsstaerke."
            );
        }

        const protectManual =
            options.protectManual !== false;

        const preserveSize =
            options.preserveSize !== false;

        const original = geometry.points.map(copyPoint);

        const n = original.length;

        const respectProtection =
            options.respectProtection !== false;

        const locked = original.map(p =>
            (
                respectProtection &&
                isPointProtected(p)
            ) ||
            (
                protectManual &&
                !!p.mode &&
                p.mode !== "auto"
            )
        );

        if (strength === 0 || locked.every(Boolean)) {

            return {
                version: geometry.version,
                smoothing: geometry.smoothing,
                points: original
            };
        }

        let current = original.map(copyPoint);

        const originalArea = area(original);
        const originalBounds = bounds(original);

        const minimumArea = Math.max(
            4,
            Math.abs(originalArea) * 0.30
        );

        const minimumWidth = Math.max(
            2,
            originalBounds.width * 0.30
        );

        const minimumHeight = Math.max(
            2,
            originalBounds.height * 0.30
        );

        const passes = 12;

        function center(points) {

            let x = 0;
            let y = 0;

            for (const p of points) {
                x += p.x;
                y += p.y;
            }

            return {
                x: x / points.length,
                y: y / points.length
            };
        }

        const originalCenter = center(original);

        for (let pass = 0; pass < passes; pass++) {

            const factor = 0.45;

            // Alle Punkte gleichzeitig berechnen.
            // Keine Abhaengigkeit von der Reihenfolge.

            const next = current.map((p, i) => {

                const result = copyPoint(p);

                if (locked[i]) return result;

                const a = current[(i - 1 + n) % n];
                const b = current[(i + 1) % n];

                const da = distance(p, a);
                const db = distance(p, b);

                const sum = da + db;

                if (sum < 1e-9) return result;

                // Gewichtung fuer ungleichmaessige
                // Abstaende zwischen Ankerpunkten.

                const targetX =
                    (a.x * db + b.x * da) / sum;

                const targetY =
                    (a.y * db + b.y * da) / sum;

                result.x +=
                    (targetX - p.x) * factor;

                result.y +=
                    (targetY - p.y) * factor;

                return result;
            });

            const nextArea = area(next);
            const nextBounds = bounds(next);

            // Uebermaessiges Schrumpfen und
            // kollabierende Konturen verhindern.

            if (
                Math.abs(nextArea) < minimumArea ||
                nextBounds.width < minimumWidth ||
                nextBounds.height < minimumHeight ||
                Math.sign(nextArea) !==
                    Math.sign(originalArea)
            ) {
                break;
            }

            current = next;
        }

        // Glaettungsstaerke durch Interpolation
        // zwischen Original und maximaler Glaettung.

        current = current.map((p, i) => {

            const a = original[i];

            if (locked[i]) return copyPoint(a);

            return {
                ...copyPoint(a),

                x: a.x + (p.x - a.x) * strength,
                y: a.y + (p.y - a.y) * strength
            };
        });

        // Flaechenerhaltende Groessenkorrektur.
        // Geschuetzte Ankerpunkte nicht verschieben.

        if (
            preserveSize &&
            !locked.some(Boolean)
        ) {

            const currentArea = area(current);

            const scale = Math.sqrt(
                Math.abs(originalArea / currentArea)
            );

            const currentCenter = center(current);

            if (
                Number.isFinite(scale) &&
                scale > 0 &&
                scale <= 2
            ) {

                current = current.map(p => ({

                    ...copyPoint(p),

                    x: originalCenter.x +
                        (p.x - currentCenter.x) * scale,

                    y: originalCenter.y +
                        (p.y - currentCenter.y) * scale
                }));
            }
        }

        const result = {
            version: geometry.version,
            smoothing: geometry.smoothing,
            points: current
        };

        validateGeometry(result);

        return result;
    }


    // Bestehende Kontur unter Beruecksichtigung
    // des tatsaechlichen Kurvenverlaufs vereinfachen.

    function simplifyContour(
        geometry, strength = 0.5, options = {}
    ) {

        validateGeometry(geometry);

        if (
            !Number.isFinite(strength) ||
            strength < 0 ||
            strength > 1
        ) {
            throw new Error(
                "Ungueltige Vereinfachungsstaerke."
            );
        }

        const respectProtection =
            options.respectProtection !== false;

        const preserveManual =
            options.preserveManual !== false;

        const smoothing = geometry.smoothing;

        const original = geometry.points.map(copyPoint);

        const result = {
            version: geometry.version,
            smoothing,
            points: original.map(copyPoint)
        };

        if (strength === 0 || original.length <= 3) {
            return result;
        }

        const n = original.length;

        const box = curveBounds(original, smoothing);

        const tolerance =
            Math.hypot(box.width, box.height) *
            0.01 * strength;

        const originalArea = area(original);

        function manual(p) {
            return !!p.mode && p.mode !== "auto";
        }

        // Manuelle Punkte und deren Nachbarn erhalten.

        const locked = original.map((p, i) => {

            if (
                respectProtection &&
                isPointProtected(p)
            ) {
                return true;
            }

            return preserveManual && (
                manual(p) ||
                manual(original[(i - 1 + n) % n]) ||
                manual(original[(i + 1) % n]) ||
                manual(original[(i - 2 + n) % n]) ||
                manual(original[(i + 2) % n])
            );
        });

        if (locked.every(Boolean)) {
            return result;
        }

        // Kurvenabschnitt als Folge von Messpunkten.

        function sampleSegment(points, index) {

            const j = (index + 1) % points.length;

            const a = points[index];
            const d = points[j];

            const ha = getHandles(
                points, index, smoothing
            ).handleOut;

            const hd = getHandles(
                points, j, smoothing
            ).handleIn;

            const b = {
                x: a.x + ha.x,
                y: a.y + ha.y
            };

            const c = {
                x: d.x + hd.x,
                y: d.y + hd.y
            };

            if (
                !ha.x && !ha.y &&
                !hd.x && !hd.y
            ) {
                return [
                    {x: a.x, y: a.y},
                    {x: d.x, y: d.y}
                ];
            }

            const samples = [];

            for (let k = 0; k <= 24; k++) {

                const t = k / 24;

                samples.push({
                    x: cubicValue(
                        a.x, b.x, c.x, d.x, t
                    ),
                    y: cubicValue(
                        a.y, b.y, c.y, d.y, t
                    )
                });
            }

            return samples;
        }

        // Originalsegmente nur einmal berechnen.

        const originalSegments = original.map(
            (_, i) => sampleSegment(original, i)
        );

        function originalPath(first, last) {

            const path = [];

            let i = first;

            while (i !== last) {

                const segment = originalSegments[i];

                for (
                    let k = 0;
                    k < segment.length - 1;
                    k++
                ) {
                    path.push(segment[k]);
                }

                i = (i + 1) % n;
            }

            path.push(original[last]);

            return path;
        }

        // Abstand eines Messpunktes zum Vergleichspfad.


        // Quadrierte Toleranz:
        // Keine Quadratwurzel pro Abstandsberechnung.

        const toleranceSquared =
            tolerance * tolerance;


        function preparePath(path) {

            const segments = [];

            for (let i = 1; i < path.length; i++) {

                const a = path[i - 1];
                const b = path[i];

                const dx = b.x - a.x;
                const dy = b.y - a.y;

                const lengthSquared =
                    dx * dx + dy * dy;

                segments.push({
                    x: a.x,
                    y: a.y,
                    dx,
                    dy,
                    inverseLength: lengthSquared > 0
                        ? 1 / lengthSquared
                        : 0
                });
            }

            return segments;
        }

        function nearSegment(point, segment) {

            const px = point.x - segment.x;
            const py = point.y - segment.y;

            const t = Math.max(0, Math.min(1,
                (
                    px * segment.dx +
                    py * segment.dy
                ) * segment.inverseLength
            ));

            const ex = px - t * segment.dx;
            const ey = py - t * segment.dy;

            return ex * ex + ey * ey
                <= toleranceSquared;
        }

        function directedTolerance(points, path) {

            const segments = preparePath(path);

            let last = 0;

            for (const point of points) {

                let found = -1;

                // Zuerst in der Umgebung des zuletzt
                // gefundenen Segments suchen.

                const first = Math.max(0, last - 2);

                const end = Math.min(
                    segments.length,
                    last + 9
                );

                for (let i = first; i < end; i++) {

                    if (nearSegment(point, segments[i])) {
                        found = i;
                        break;
                    }
                }

                // Vollstaendige Suche als Rueckfall.

                if (found < 0) {

                    for (
                        let i = 0;
                        i < segments.length;
                        i++
                    ) {

                        if (i >= first && i < end) {
                            continue;
                        }

                        if (
                            nearSegment(
                                point, segments[i]
                            )
                        ) {
                            found = i;
                            break;
                        }
                    }
                }

                if (found < 0) {
                    return false;
                }

                last = found;
            }

            return true;
        }

        function withinTolerance(a, b) {

            return directedTolerance(a, b) &&
                   directedTolerance(b, a);
        }


        // Doppelt verkettete, geschlossene Kontur.

        const nodes = original.map((point, index) => ({
            point,
            index,
            locked: locked[index],
            prev: null,
            next: null
        }));

        for (let i = 0; i < n; i++) {

            nodes[i].prev =
                nodes[(i - 1 + n) % n];

            nodes[i].next =
                nodes[(i + 1) % n];
        }

        let head = nodes[0];
        let count = n;
        let currentArea = originalArea;
        let currentBounds = bounds(original);

        function collectPoints() {

            const points = [];

            let node = head;

            do {

                points.push(node.point);
                node = node.next;

            } while (node !== head);

            return points;
        }

        function cross(a, b) {

            return a.x * b.y - a.y * b.x;
        }

        // Fuer einen Kurvenabschnitt werden nur
        // vier aufeinanderfolgende Punkte benoetigt.

        function sampleNodeSegment(node) {

            const local = [
                node.prev.point,
                node.point,
                node.next.point,
                node.next.next.point
            ];

            return sampleSegment(local, 1);
        }

        let changed = true;

        while (changed && count > 3) {

            changed = false;

            let node = head;
            let remaining = count;

            while (remaining > 0 && count > 3) {

                remaining--;

                if (node.locked) {

                    node = node.next;
                    continue;
                }

                const left = node.prev;
                const right = node.next;

                // Punkt probeweise ausketten.

                left.next = right;
                right.prev = left;

                const affected = [
                    left.prev,
                    left,
                    right
                ];

                let acceptable = true;

                for (const first of affected) {

                    const reference = originalPath(
                        first.index,
                        first.next.index
                    );

                    const proposed =
                        sampleNodeSegment(first);

                    if (!withinTolerance(
                        reference, proposed
                    )) {

                        acceptable = false;
                        break;
                    }
                }

                // Flaeche inkrementell aktualisieren.

                const candidateArea = currentArea + (
                    cross(left.point, right.point) -
                    cross(left.point, node.point) -
                    cross(node.point, right.point)
                ) / 2;

                if (
                    Math.sign(candidateArea) !==
                    Math.sign(originalArea) ||
                    Math.abs(candidateArea) < 4
                ) {

                    acceptable = false;
                }

                let candidateBounds = currentBounds;

                const oldHead = head;

                if (node === head) {
                    head = right;
                }

                // Abmessungen nur dann neu berechnen,
                // wenn ein bisheriger Extrempunkt
                // entfernt werden soll.

                if (acceptable) {

                    const p = node.point;

                    if (
                        p.x <= currentBounds.x ||
                        p.x >= currentBounds.x +
                            currentBounds.width ||
                        p.y <= currentBounds.y ||
                        p.y >= currentBounds.y +
                            currentBounds.height
                    ) {

                        candidateBounds =
                            bounds(collectPoints());
                    }

                    if (
                        candidateBounds.width < 2 ||
                        candidateBounds.height < 2
                    ) {

                        acceptable = false;
                    }
                }

                if (!acceptable) {

                    // Urspruengliche Verbindungen
                    // wiederherstellen.

                    left.next = node;
                    right.prev = node;

                    head = oldHead;

                    node = right;
                    continue;
                }

                // Punktentfernung uebernehmen.

                count--;
                currentArea = candidateArea;
                currentBounds = candidateBounds;

                changed = true;

                // Wie bisher den naechsten Punkt
                // in diesem Durchlauf ueberspringen.

                node = right;

                if (remaining > 0) {

                    node = node.next;
                    remaining--;
                }
            }

            // Numerische Rundungsfehler der
            // Flaechenberechnung nicht akkumulieren.

            currentArea = area(collectPoints());
        }

        result.points = collectPoints().map(copyPoint);

        validateGeometry(result);

        return result;
    }

    function normalize(points) {

        validate(points);

        const box = bounds(points);

        return {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height,
            points: points.map(p => ({
                ...copyPoint(p),
                x: p.x - box.x,
                y: p.y - box.y
            }))
        };
    }

    // Geschlossene Kontur als Zeichenpfad.
    // smoothing: 0 = gerade Linien, 1 = weiche Kurven.

    function commands(points, smoothing = 0) {

        validate(points);

        smoothing = Math.max(
            0, Math.min(1, smoothing)
        );

        const result = [
            ["M", points[0].x, points[0].y]
        ];

        const n = points.length;

        const handles = points.map(
            (_, i) => getHandles(points, i, smoothing)
        );

        for (let i = 0; i < n; i++) {

            const j = (i + 1) % n;

            const current = points[i];
            const next = points[j];

            const a = handles[i].handleOut;
            const b = handles[j].handleIn;

            if (
                !a.x && !a.y &&
                !b.x && !b.y
            ) {

                result.push([
                    "L", next.x, next.y
                ]);

            } else {

                result.push([
                    "C",
                    current.x + a.x,
                    current.y + a.y,
                    next.x + b.x,
                    next.y + b.y,
                    next.x,
                    next.y
                ]);
            }
        }

        result.push(["Z"]);

        return result;
    }


    // Position auf einer kubischen Bezierkurve.

    function cubicValue(a, b, c, d, t) {

        const u = 1 - t;

        return u*u*u*a +
               3*u*u*t*b +
               3*u*t*t*c +
               t*t*t*d;
    }

    // Nullstellen der ersten Ableitung.

    function cubicExtrema(a, b, c, d) {

        const A = -a + 3*b - 3*c + d;
        const B = 2*(a - 2*b + c);
        const C = b - a;

        const epsilon = 1e-10;

        let roots = [];

        if (Math.abs(A) < epsilon) {

            if (Math.abs(B) >= epsilon) {
                roots.push(-C / B);
            }

        } else {

            const discriminant = B*B - 4*A*C;

            if (discriminant >= 0) {

                const root = Math.sqrt(discriminant);

                roots.push(
                    (-B + root) / (2*A),
                    (-B - root) / (2*A)
                );
            }
        }

        return roots.filter(t =>
            Number.isFinite(t) && t > 0 && t < 1
        );
    }

    // Tatsaechliche Kurvenbegrenzung statt
    // Begrenzung aller Kontrollpunkte.

    function curveBounds(points, smoothing = 0) {

        const path = commands(points, smoothing);

        const extent = [];

        let current = null;

        for (const [command, ...args] of path) {

            if (command === "M" || command === "L") {

                current = {
                    x: args[0],
                    y: args[1]
                };

                extent.push(current);

            } else if (command === "C") {

                const a = current;

                const b = {
                    x: args[0],
                    y: args[1]
                };

                const c = {
                    x: args[2],
                    y: args[3]
                };

                const d = {
                    x: args[4],
                    y: args[5]
                };

                const roots = [
                    ...cubicExtrema(a.x, b.x, c.x, d.x),
                    ...cubicExtrema(a.y, b.y, c.y, d.y)
                ];

                for (const t of roots) {

                    extent.push({
                        x: cubicValue(
                            a.x, b.x, c.x, d.x, t
                        ),
                        y: cubicValue(
                            a.y, b.y, c.y, d.y, t
                        )
                    });
                }

                extent.push(d);

                current = d;
            }
        }

        return bounds(extent);
    }

    // Gemeinsame Maskenerstellung fuer Zeichnen
    // und nachtraegliche Konturbearbeitung.

    function normalizeColor(value) {

        if (typeof value !== "string") {
            return "#9b69cf";
        }

        try {
            return "#" + new fabric.Color(value).toHex();
        } catch {
            return "#9b69cf";
        }
    }

    function getPhotoColor(obj) {

        if (!obj) return "#9b69cf";

        if (obj.designerShape === "freeform") {
            return normalizeColor(
                obj.designerFreeformColor || "#9b69cf"
            );
        }

        return normalizeColor(obj.fill);
    }

    function createMask(
        points,
        smoothing = 0,
        color = "#9b69cf"
    ) {

        validate(points);

        if (!Number.isFinite(smoothing) ||
            smoothing < 0 || smoothing > 1) {

            throw new Error("Ungueltige Glaettung.");
        }

        const box = curveBounds(points, smoothing);

        const x = Math.floor(box.x);
        const y = Math.floor(box.y);

        const width =
            Math.ceil(box.x + box.width) - x;

        const height =
            Math.ceil(box.y + box.height) - y;

        if (
            width < 1 || height < 1 ||
            width > 8000 || height > 8000 ||
            width * height > 64000000
        ) {
            throw new Error("Ungueltige Maskengroesse.");
        }

        const mask = document.createElement("canvas");

        mask.width = width;
        mask.height = height;

        const ctx = mask.getContext("2d");

        const localPoints = points.map(p => ({
            ...copyPoint(p),
            x: p.x - x,
            y: p.y - y
        }));

        drawPath(ctx, localPoints, smoothing);

        ctx.fillStyle = normalizeColor(color);
        ctx.fill();

        return {
            x,
            y,
            width,
            height,
            points: localPoints,
            smoothing,
            color: normalizeColor(color),
            canvas: mask
        };
    }

    function drawPath(ctx, points, smoothing = 0) {

        ctx.beginPath();

        for (const [command, ...args] of
            commands(points, smoothing)) {

            switch (command) {

                case "M":
                    ctx.moveTo(...args);
                    break;

                case "L":
                    ctx.lineTo(...args);
                    break;

                case "C":
                    ctx.bezierCurveTo(...args);
                    break;

                case "Z":
                    ctx.closePath();
                    break;
            }
        }
    }

    return {
        MAX_POINTS,
        POINT_MODES,
        copyPoint,
        validateGeometry,
        upgradeGeometry,
        getHandles,
        setPointMode,
        moveHandle,
        splitSegment,
        smoothContour,
        simplifyContour,
        isPointProtected,
        setPointProtection,
        setContourProtection,
        distance,
        clean,
        segmentDistance,
        simplify,
        area,
        bounds,
        validate,
        normalize,
        commands,
        curveBounds,
        normalizeColor,
        getPhotoColor,
        createMask,
        drawPath
    };

})();
