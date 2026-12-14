"use strict";

const FreeformOffset = (() => {

    const G = FreeformGeometry;

    const VERSION = "0.4.0";

    const DEFAULT_TOLERANCE = 0.25;
    const MAX_FLATTEN_POINTS = 65536;
    const MAX_DEPTH = 24;

    function midpoint(a, b) {

        return {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2
        };
    }

    function pointSegmentDistance(p, a, b) {

        const dx = b.x - a.x;
        const dy = b.y - a.y;

        const lengthSquared =
            dx * dx + dy * dy;

        if (lengthSquared === 0) {

            return Math.hypot(
                p.x - a.x,
                p.y - a.y
            );
        }

        const t = Math.max(
            0,
            Math.min(
                1,
                (
                    (p.x - a.x) * dx +
                    (p.y - a.y) * dy
                ) / lengthSquared
            )
        );

        return Math.hypot(
            p.x - (a.x + t * dx),
            p.y - (a.y + t * dy)
        );
    }

    function appendPoint(points, p) {

        const last = points[points.length - 1];

        if (
            last &&
            last.x === p.x &&
            last.y === p.y
        ) return;

        if (points.length >= MAX_FLATTEN_POINTS) {

            throw new Error(
                "Konturapproximation zu komplex."
            );
        }

        points.push({
            x: p.x,
            y: p.y
        });
    }

    function flattenCubic(
        a, b, c, d,
        tolerance,
        output,
        depth = 0
    ) {

        const error = Math.max(
            pointSegmentDistance(b, a, d),
            pointSegmentDistance(c, a, d)
        );

        if (error <= tolerance) {

            appendPoint(output, d);

            return;
        }

        if (depth >= MAX_DEPTH) {

            throw new Error(
                "Kurvengenauigkeit nicht erreichbar."
            );
        }

        // De-Casteljau-Unterteilung bei t = 0.5.

        const ab = midpoint(a, b);
        const bc = midpoint(b, c);
        const cd = midpoint(c, d);

        const abc = midpoint(ab, bc);
        const bcd = midpoint(bc, cd);

        const center = midpoint(abc, bcd);

        flattenCubic(
            a, ab, abc, center,
            tolerance, output, depth + 1
        );

        flattenCubic(
            center, bcd, cd, d,
            tolerance, output, depth + 1
        );
    }

    function flattenGeometry(
        geometry,
        tolerance = DEFAULT_TOLERANCE
    ) {

        G.validateGeometry(geometry);

        if (
            !Number.isFinite(tolerance) ||
            tolerance <= 0 ||
            tolerance > 10
        ) {

            throw new Error(
                "Ungueltige Approximationstoleranz."
            );
        }

        const commands = G.commands(
            geometry.points,
            geometry.smoothing
        );

        const output = [];

        let current = null;

        for (const [command, ...args] of commands) {

            switch (command) {

                case "M":
                case "L":

                    current = {
                        x: args[0],
                        y: args[1]
                    };

                    appendPoint(output, current);

                    break;

                case "C": {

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

                    flattenCubic(
                        current, b, c, d,
                        tolerance, output
                    );

                    current = d;

                    break;
                }

                case "Z":
                    break;

                default:

                    throw new Error(
                        "Unbekanntes Geometriekommando."
                    );
            }
        }

        // Clipper erwartet keinen doppelt
        // vorhandenen Schlusspunkt.

        if (output.length > 1) {

            const first = output[0];
            const last = output[output.length - 1];

            if (
                first.x === last.x &&
                first.y === last.y
            ) {

                output.pop();
            }
        }

        if (output.length < 3) {

            throw new Error(
                "Konturapproximation ungueltig."
            );
        }

        return output;
    }


    // True Offset mit Clipper 6.4.2.

    const SCALE = 1000;
    const ARC_TOLERANCE = 0.1;
    const MITER_LIMIT = 2;
    const MAX_OFFSET = 8000;

    function toClipperPath(points) {

        const result = [];

        for (const p of points) {

            const next = {
                X: Math.round(p.x * SCALE),
                Y: Math.round(p.y * SCALE)
            };

            const last = result[result.length - 1];

            if (
                last &&
                last.X === next.X &&
                last.Y === next.Y
            ) continue;

            result.push(next);
        }

        if (result.length > 1) {

            const first = result[0];
            const last = result[result.length - 1];

            if (
                first.X === last.X &&
                first.Y === last.Y
            ) result.pop();
        }

        if (result.length < 3) {

            throw new Error(
                "Kontur nach Quantisierung ungueltig."
            );
        }

        return result;
    }


    // Direkte Topologiepruefung quantisierter Polygone.

    function orientation(a, b, c) {

        const cross =
            BigInt(b.X-a.X)*BigInt(c.Y-a.Y) -
            BigInt(b.Y-a.Y)*BigInt(c.X-a.X);

        return cross > 0n ? 1 :
               cross < 0n ? -1 : 0;
    }

    function onSegment(a, b, p) {

        return (
            p.X >= Math.min(a.X,b.X) &&
            p.X <= Math.max(a.X,b.X) &&
            p.Y >= Math.min(a.Y,b.Y) &&
            p.Y <= Math.max(a.Y,b.Y) &&
            orientation(a,b,p) === 0
        );
    }

    function segmentsIntersect(a, b, c, d) {

        const o1 = orientation(a,b,c);
        const o2 = orientation(a,b,d);
        const o3 = orientation(c,d,a);
        const o4 = orientation(c,d,b);

        if (o1 === 0 && onSegment(a,b,c)) return true;
        if (o2 === 0 && onSegment(a,b,d)) return true;
        if (o3 === 0 && onSegment(c,d,a)) return true;
        if (o4 === 0 && onSegment(c,d,b)) return true;

        return o1*o2 < 0 && o3*o4 < 0;
    }

    function boxesOverlap(a, b) {

        return (
            a.minX <= b.maxX &&
            a.maxX >= b.minX &&
            a.minY <= b.maxY &&
            a.maxY >= b.minY
        );
    }

    function validatePathTopology(path) {

        const n = path.length;

        if (n < 3) {

            throw new Error(
                "Kontur enthaelt zu wenige Punkte."
            );
        }

        const seen = new Set();

        for (let i = 0; i < n; i++) {

            const a = path[i];

            if (
                !Number.isSafeInteger(a.X) ||
                !Number.isSafeInteger(a.Y) ||
                Math.abs(a.X) > 64000000 ||
                Math.abs(a.Y) > 64000000
            ) {

                throw new Error(
                    "Ungueltige Polygonkoordinaten."
                );
            }

            const key = a.X + "," + a.Y;

            if (seen.has(key)) {

                throw new Error(
                    "Kontur enthaelt doppelte Eckpunkte."
                );
            }

            seen.add(key);
        }

        // Benachbarte Segmente duerfen sich nur
        // am gemeinsamen Endpunkt beruehren.

        for (let i = 0; i < n; i++) {

            const a = path[(i+n-1) % n];
            const b = path[i];
            const c = path[(i+1) % n];

            if (orientation(a,b,c) === 0) {

                const dot =
                    BigInt(a.X-b.X)*BigInt(c.X-b.X) +
                    BigInt(a.Y-b.Y)*BigInt(c.Y-b.Y);

                if (dot > 0n) {

                    throw new Error(
                        "Kontur enthaelt zuruecklaufende Segmente."
                    );
                }
            }
        }

        const tree = buildSegmentTree(path);

        let checks = 0;

        const MAX_CHECKS = 5000000;

        for (let i = 0; i < n; i++) {

            const a = path[i];
            const b = path[(i+1) % n];

            const box = {
                minX: Math.min(a.X,b.X),
                minY: Math.min(a.Y,b.Y),
                maxX: Math.max(a.X,b.X),
                maxY: Math.max(a.Y,b.Y)
            };

            function visit(node) {

                if (!boxesOverlap(box,node)) return;

                if (++checks > MAX_CHECKS) {

                    throw new Error(
                        "Topologiepruefung zu komplex."
                    );
                }

                if (node.segments) {

                    for (const segment of node.segments) {

                        const j = segment.index;

                        // Jedes Segmentpaar nur einmal.

                        if (j <= i) continue;

                        // Direkte Nachbarn bereits geprueft.

                        if (j === i+1) continue;

                        if (i === 0 && j === n-1) continue;

                        if (!boxesOverlap(box,segment)) {
                            continue;
                        }

                        if (segmentsIntersect(
                            a,b,segment.a,segment.b
                        )) {

                            throw new Error(
                                "Kontur enthaelt " +
                                "Selbstueberschneidungen " +
                                "oder Selbstberuehrungen."
                            );
                        }
                    }

                    return;
                }

                visit(node.left);
                visit(node.right);
            }

            visit(tree);
        }

        return true;
    }

    function validateSimplePath(C, path) {

        validatePathTopology(path);

        // Clipper prueft die Polygonstruktur.
        // Keine automatische Reparatur uebernehmen.

        const simple = C.Clipper.SimplifyPolygon(
            path,
            C.PolyFillType.pftEvenOdd
        );

        if (simple.length !== 1) {

            throw new Error(
                "Ausgangskontur ist nicht eindeutig."
            );
        }

        const originalArea = Math.abs(
            C.Clipper.Area(path)
        );

        const simpleArea = Math.abs(
            C.Clipper.Area(simple[0])
        );

        if (
            originalArea === 0 ||
            Math.abs(originalArea - simpleArea) > 0.5
        ) {

            throw new Error(
                "Ausgangskontur enthaelt Ueberschneidungen."
            );
        }

        return simple[0];
    }


    // Kontrollierte Reduzierung komplexer Offset-Konturen.

    const REDUCTION_TOLERANCE = 0.1;

    const CLEAN_TOLERANCES = [
        0.001,
        0.005,
        0.010,
        0.025,
        0.050,
        0.100
    ];

    function buildSegmentTree(path) {

        const segments = path.map((a, i) => {

            const b = path[(i+1) % path.length];

            return {
                a, b,
                index: i,
                minX: Math.min(a.X, b.X),
                minY: Math.min(a.Y, b.Y),
                maxX: Math.max(a.X, b.X),
                maxY: Math.max(a.Y, b.Y)
            };
        });

        function build(items) {

            const node = {
                minX: Infinity,
                minY: Infinity,
                maxX: -Infinity,
                maxY: -Infinity
            };

            for (const item of items) {

                node.minX = Math.min(
                    node.minX, item.minX
                );

                node.minY = Math.min(
                    node.minY, item.minY
                );

                node.maxX = Math.max(
                    node.maxX, item.maxX
                );

                node.maxY = Math.max(
                    node.maxY, item.maxY
                );
            }

            if (items.length <= 8) {

                node.segments = items;

                return node;
            }

            const splitX =
                node.maxX - node.minX >=
                node.maxY - node.minY;

            items.sort((a, b) => splitX
                ? (a.minX+a.maxX) -
                  (b.minX+b.maxX)
                : (a.minY+a.maxY) -
                  (b.minY+b.maxY)
            );

            const middle =
                Math.floor(items.length / 2);

            node.left = build(
                items.slice(0, middle)
            );

            node.right = build(
                items.slice(middle)
            );

            return node;
        }

        return build(segments);
    }

    function boxDistanceSquared(p, box) {

        const dx = Math.max(
            box.minX - p.X,
            0,
            p.X - box.maxX
        );

        const dy = Math.max(
            box.minY - p.Y,
            0,
            p.Y - box.maxY
        );

        return dx*dx + dy*dy;
    }

    function segmentDistanceSquared(p, a, b) {

        const dx = b.X - a.X;
        const dy = b.Y - a.Y;

        const length = dx*dx + dy*dy;

        const t = length === 0 ? 0 :
            Math.max(0, Math.min(1,
                ((p.X-a.X)*dx +
                 (p.Y-a.Y)*dy) / length
            ));

        const x = p.X - a.X - t*dx;
        const y = p.Y - a.Y - t*dy;

        return x*x + y*y;
    }

    function nearestDistance(p, tree) {

        let best = Infinity;

        function visit(node) {

            if (
                boxDistanceSquared(p, node) >= best
            ) return;

            if (node.segments) {

                for (const segment of node.segments) {

                    best = Math.min(
                        best,
                        segmentDistanceSquared(
                            p,
                            segment.a,
                            segment.b
                        )
                    );
                }

                return;
            }

            const leftDistance =
                boxDistanceSquared(p, node.left);

            const rightDistance =
                boxDistanceSquared(p, node.right);

            if (leftDistance <= rightDistance) {

                visit(node.left);
                visit(node.right);

            } else {

                visit(node.right);
                visit(node.left);
            }
        }

        visit(tree);

        return Math.sqrt(best);
    }

    function checkDirectedDeviation(
        source,
        targetTree,
        tolerance
    ) {

        // Alle Werte hier in Clipper-Einheiten.

        const limit = tolerance * SCALE;

        // Kleiner numerischer Sicherheitsabstand.

        const safeLimit = limit - 0.000001;

        const distances = source.map(p =>
            nearestDistance(p, targetTree)
        );

        if (distances.some(d => d > safeLimit)) {

            return false;
        }

        let checks = 0;

        const MAX_CHECKS = 1000000;

        function checkSegment(a, b, da, db, depth) {

            if (++checks > MAX_CHECKS) {

                return false;
            }

            const length = Math.hypot(
                b.X-a.X,
                b.Y-a.Y
            );

            // Die Distanzfunktion ist 1-Lipschitz.
            // Damit erhalten wir eine obere Schranke
            // fuer das gesamte Segment.

            const upperBound =
                (da + db + length) / 2;

            if (upperBound <= safeLimit) {

                return true;
            }

            if (depth >= 24) {

                return false;
            }

            const middle = {
                X: (a.X+b.X)/2,
                Y: (a.Y+b.Y)/2
            };

            const dm = nearestDistance(
                middle,
                targetTree
            );

            if (dm > safeLimit) {

                return false;
            }

            return checkSegment(
                a, middle, da, dm, depth+1
            ) && checkSegment(
                middle, b, dm, db, depth+1
            );
        }

        for (let i = 0; i < source.length; i++) {

            const j = (i+1) % source.length;

            if (!checkSegment(
                source[i],
                source[j],
                distances[i],
                distances[j],
                0
            )) {

                return false;
            }
        }

        return true;
    }

    function checkDeviation(
        original,
        candidate,
        tolerance = REDUCTION_TOLERANCE
    ) {

        if (
            original.length < 3 ||
            candidate.length < 3
        ) return false;

        if (
            !Number.isFinite(tolerance) ||
            tolerance <= 0
        ) return false;

        const originalTree =
            buildSegmentTree(original);

        const candidateTree =
            buildSegmentTree(candidate);

        return checkDirectedDeviation(
            original,
            candidateTree,
            tolerance
        ) && checkDirectedDeviation(
            candidate,
            originalTree,
            tolerance
        );
    }

    function reduceOffsetPath(C, original) {

        if (original.length <= G.MAX_POINTS) {

            return original;
        }

        for (const tolerance of CLEAN_TOLERANCES) {

            const candidate =
                C.Clipper.CleanPolygon(
                    original.map(p => ({
                        X: p.X,
                        Y: p.Y
                    })),
                    tolerance * SCALE
                );

            if (
                candidate.length < 3 ||
                candidate.length > G.MAX_POINTS
            ) continue;

            if (
                C.Clipper.Orientation(candidate) !==
                C.Clipper.Orientation(original)
            ) continue;

            try {

                validateSimplePath(C, candidate);

            } catch (error) {

                continue;
            }

            if (!checkDeviation(
                original,
                candidate,
                REDUCTION_TOLERANCE
            )) continue;

            return candidate;
        }

        throw new Error(
            "Offset kann nicht innerhalb der " +
            "erlaubten Genauigkeit auf " +
            G.MAX_POINTS +
            " Ankerpunkte reduziert werden."
        );
    }

    function offsetGeometry(
        geometry,
        delta = 0,
        options = {}
    ) {

        G.validateGeometry(geometry);

        if (
            !Number.isFinite(delta) ||
            Math.abs(delta) > MAX_OFFSET
        ) {

            throw new Error(
                "Ungueltiger Konturabstand."
            );
        }

        const join = options.join ?? "round";

        if (
            join !== "round" &&
            join !== "miter"
        ) {

            throw new Error(
                "Ungueltiger Konturuebergang."
            );
        }

        // Bei 0 px bleiben alle Metadaten erhalten.

        if (delta === 0) {

            return {
                version: geometry.version,
                smoothing: geometry.smoothing,
                points: geometry.points.map(G.copyPoint)
            };
        }

        if (typeof ClipperLib === "undefined") {

            throw new Error(
                "Clipper-Bibliothek nicht geladen."
            );
        }

        const C = ClipperLib;

        const polygon = flattenGeometry(
            geometry,
            DEFAULT_TOLERANCE
        );

        let path = toClipperPath(polygon);

        path = validateSimplePath(C, path);

        // Einheitliche Orientierung sicherstellen.

        if (!C.Clipper.Orientation(path)) {

            path.reverse();
        }

        const offset = new C.ClipperOffset(
            MITER_LIMIT,
            ARC_TOLERANCE * SCALE
        );

        offset.AddPath(
            path,
            join === "round"
                ? C.JoinType.jtRound
                : C.JoinType.jtMiter,
            C.EndType.etClosedPolygon
        );

        const solution = new C.PolyTree();

        offset.Execute(
            solution,
            delta * SCALE
        );

        const roots = solution.Childs();

        if (roots.length === 0) {

            throw new Error(
                "Kontur vollstaendig verschwunden."
            );
        }

        if (roots.length !== 1) {

            throw new Error(
                "Offset erzeugt mehrere getrennte Konturen."
            );
        }

        const root = roots[0];

        if (
            root.IsHole() ||
            root.Childs().length !== 0
        ) {

            throw new Error(
                "Offset erzeugt nicht unterstuetzte Loecher."
            );
        }

        const originalResult = root.Contour();

        validatePathTopology(originalResult);

        const result = reduceOffsetPath(
            C,
            originalResult
        );

        if (result !== originalResult) {

            validatePathTopology(result);
        }

        const points = result.map(p => ({
            x: p.X / SCALE,
            y: p.Y / SCALE,
            mode: "auto",
            protected: false
        }));

        // Keine nachtraegliche Kurvenglaettung:
        // Sie wuerde die Offset-Geometrie veraendern.

        const output = {
            version: 2,
            smoothing: 0,
            points
        };

        G.validateGeometry(output);

        const box = G.curveBounds(
            output.points,
            output.smoothing
        );

        const width =
            Math.ceil(box.x + box.width) -
            Math.floor(box.x);

        const height =
            Math.ceil(box.y + box.height) -
            Math.floor(box.y);

        if (
            width > 8000 ||
            height > 8000 ||
            width * height > 64000000
        ) {

            throw new Error(
                "Offset ueberschreitet maximale Maskengroesse."
            );
        }

        return output;
    }

    return Object.freeze({
        VERSION,
        DEFAULT_TOLERANCE,
        MAX_FLATTEN_POINTS,
        SCALE,
        ARC_TOLERANCE,
        MITER_LIMIT,
        MAX_OFFSET,
        flattenGeometry,
        REDUCTION_TOLERANCE,
        validatePathTopology,
        checkDeviation,
        offsetGeometry
    });

})();
