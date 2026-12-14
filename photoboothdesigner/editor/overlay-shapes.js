"use strict";

function shapeConvexHull(points) {
    points.sort((a, b) =>
        a.x - b.x || a.y - b.y
    );

    function cross(o, a, b) {
        return (a.x - o.x) * (b.y - o.y) -
               (a.y - o.y) * (b.x - o.x);
    }

    const lower = [];
    const upper = [];

    for (const p of points) {
        while (
            lower.length >= 2 &&
            cross(
                lower[lower.length - 2],
                lower[lower.length - 1],
                p
            ) <= 0
        ) {
            lower.pop();
        }

        lower.push(p);
    }

    for (let i = points.length - 1; i >= 0; i--) {
        const p = points[i];

        while (
            upper.length >= 2 &&
            cross(
                upper[upper.length - 2],
                upper[upper.length - 1],
                p
            ) <= 0
        ) {
            upper.pop();
        }

        upper.push(p);
    }

    lower.pop();
    upper.pop();

    return lower.concat(upper);
}

function shapeBounds(points, angle) {
    const rad = angle * Math.PI / 180;

    const c = Math.cos(rad);
    const s = Math.sin(rad);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const p of points) {
        const x = p.x * c + p.y * s;
        const y = -p.x * s + p.y * c;

        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
    }

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const width = maxX - minX + 1;
    const height = maxY - minY + 1;

    return {
        angle,
        width,
        height,
        centerX: cx * c - cy * s,
        centerY: cx * s + cy * c,
        area: width * height
    };
}

function shapeMinimumRectangle(hull) {
    let best = shapeBounds(hull, 0);

    for (let i = 0; i < hull.length; i++) {
        const a = hull[i];
        const b = hull[(i + 1) % hull.length];

        let angle = Math.atan2(
            b.y - a.y,
            b.x - a.x
        ) * 180 / Math.PI;

        while (angle >= 45) angle -= 90;
        while (angle < -45) angle += 90;

        const bounds = shapeBounds(hull, angle);

        if (bounds.area < best.area) {
            best = bounds;
        }
    }

    return best;
}

function classifyOverlayShape(
    queue,
    area,
    imageWidth,
    region,
    overlap = 5
) {
    const rows = new Map();

    let xx = 0;
    let yy = 0;
    let xy = 0;

    const cx = region.centerX;
    const cy = region.centerY;

    for (let i = 0; i < area; i++) {
        const index = queue[i];

        const x = index % imageWidth;
        const y = Math.floor(index / imageWidth);

        const row = rows.get(y);

        if (row) {
            row.min = Math.min(row.min, x);
            row.max = Math.max(row.max, x);
        } else {
            rows.set(y, {min: x, max: x});
        }

        const dx = x - cx;
        const dy = y - cy;

        xx += dx * dx;
        yy += dy * dy;
        xy += dx * dy;
    }

    xx /= area;
    yy /= area;
    xy /= area;

    const points = [];

    for (const [y, row] of rows) {
        points.push({x: row.min, y});

        if (row.max !== row.min) {
            points.push({x: row.max, y});
        }
    }

    const hull = shapeConvexHull(points);

    if (hull.length < 3) {
        return {
            shape: "freiform",
            angle: 0,
            frameWidth: region.width + 2 * overlap,
            frameHeight: region.height + 2 * overlap,
            frameCenterX: region.x + (region.width - 1) / 2,
            frameCenterY: region.y + (region.height - 1) / 2
        };
    }

    const rect = shapeMinimumRectangle(hull);

    const rectangularity = area / rect.area;

    const aspect =
        Math.max(rect.width, rect.height) /
        Math.max(1, Math.min(rect.width, rect.height));

    let shape = "freiform";
    let angle = 0;

    let ellipseAngle = 0;
    let ellipseFit = 0;
    let ellipseAspect = 0;

    if (rectangularity >= 0.90) {

        shape = aspect < 1.08
            ? "quadrat"
            : "rechteck";

        if (rectangularity < 0.985) {
            shape = "abgerundetes_" + shape;
        }

        angle = rect.angle;

    } else {

        const trace = xx + yy;

        const delta = Math.sqrt(
            (xx - yy) ** 2 + 4 * xy * xy
        );

        const major = (trace + delta) / 2;
        const minor = (trace - delta) / 2;

        const rx = 2 * Math.sqrt(Math.max(major, 0));
        const ry = 2 * Math.sqrt(Math.max(minor, 0));

        ellipseAngle = 0.5 * Math.atan2(
            2 * xy, xx - yy
        ) * 180 / Math.PI;

        const ellipseArea = Math.PI * rx * ry;

        ellipseFit = area / Math.max(1, ellipseArea);
        ellipseAspect = rx / Math.max(1, ry);

        const rad = ellipseAngle * Math.PI / 180;

        const c = Math.cos(rad);
        const s = Math.sin(rad);

        let inside = 0;

        if (rx > 0 && ry > 0) {
            for (let i = 0; i < area; i++) {
                const index = queue[i];

                const dx = index % imageWidth - cx;
                const dy =
                    Math.floor(index / imageWidth) - cy;

                const u = dx * c + dy * s;
                const v = -dx * s + dy * c;

                if (
                    (u / rx) ** 2 +
                    (v / ry) ** 2 <= 1
                ) {
                    inside++;
                }
            }
        }

        const coverage = inside / area;

        if (
            Math.abs(ellipseFit - 1) < 0.06 &&
            coverage >= 0.97
        ) {
            if (ellipseAspect < 1.08) {
                shape = "kreis";
                angle = 0;
            } else {
                shape = "oval";
                angle = ellipseAngle;
            }
        }
    }

    angle = Math.round(angle);

    const frame = shapeBounds(hull, angle);

    return {
        shape,
        angle,
        minimumAngle: Math.round(rect.angle),
        frameWidth: Math.ceil(frame.width) + 2 * overlap,
        frameHeight: Math.ceil(frame.height) + 2 * overlap,
        frameCenterX: frame.centerX,
        frameCenterY: frame.centerY,
        rectangularity,
        ellipseFit,
        ellipseAspect,
        overlap
    };
}

console.log("Formerkennung v0.8.2 bereit");
