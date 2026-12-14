"use strict";

(function () {

    const WIDTH = 88;
    const HEIGHT = 68;
    const PADDING = 8;

    const cache = new WeakMap();

    let backgroundCache = null;
    let pending = false;

    function createSurface() {

        const surface = document.createElement("canvas");

        surface.width = WIDTH;
        surface.height = HEIGHT;

        return surface;
    }

    function fitSize(width, height) {

        width = Math.max(1, width || 1);
        height = Math.max(1, height || 1);

        const scale = Math.min(
            (WIDTH - PADDING * 2) / width,
            (HEIGHT - PADDING * 2) / height
        );

        return {
            width: width * scale,
            height: height * scale
        };
    }

    function objectSignature(obj) {

        return JSON.stringify([
            obj.designerType,
            obj.designerShape,
            obj.width,
            obj.height,
            obj.scaleX,
            obj.scaleY,
            obj.fill,
            obj.stroke,
            obj.strokeWidth,
            obj.opacity,
            obj.text,
            obj.fontFamily,
            obj.fontSize,
            obj.fontWeight,
            obj.fontStyle,
            obj.underline,
            obj.cropX,
            obj.cropY,
            obj.flipX,
            obj.flipY
        ]);
    }

    function drawImage(ctx, obj) {

        const image = obj.getElement();

        if (!image) return;

        const width = obj.width || image.width;
        const height = obj.height || image.height;

        const size = fitSize(
            width * Math.abs(obj.scaleX || 1),
            height * Math.abs(obj.scaleY || 1)
        );

        ctx.save();

        ctx.translate(WIDTH / 2, HEIGHT / 2);

        ctx.scale(
            obj.flipX ? -1 : 1,
            obj.flipY ? -1 : 1
        );

        ctx.drawImage(
            image,
            obj.cropX || 0,
            obj.cropY || 0,
            width,
            height,
            -size.width / 2,
            -size.height / 2,
            size.width,
            size.height
        );

        ctx.restore();
    }

    function drawText(ctx, obj) {

        const family = obj.fontFamily || "Arial";

        const text = String(obj.text || "Aa")
            .split(/\r?\n/)[0]
            .trim()
            .slice(0, 20) || "Aa";

        const style = obj.fontStyle || "normal";
        const weight = obj.fontWeight || "normal";

        ctx.font = `${style} ${weight} 36px "${family}"`;

        const measured = ctx.measureText(text).width;

        const fontSize = Math.min(
            36,
            36 * (WIDTH - PADDING * 2) /
                Math.max(1, measured)
        );

        ctx.font =
            `${style} ${weight} ${fontSize}px "${family}"`;

        ctx.fillStyle =
            typeof obj.fill === "string"
                ? obj.fill
                : "#222222";

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        ctx.fillText(text, WIDTH / 2, HEIGHT / 2);

        if (obj.underline) {

            const w = ctx.measureText(text).width;

            ctx.fillRect(
                (WIDTH - w) / 2,
                HEIGHT / 2 + fontSize * 0.55,
                w,
                2
            );
        }
    }

    function drawShape(ctx, obj) {

        const size = fitSize(
            obj.width * Math.abs(obj.scaleX || 1),
            obj.height * Math.abs(obj.scaleY || 1)
        );

        ctx.fillStyle =
            typeof obj.fill === "string"
                ? obj.fill
                : "#91b5ce";

        ctx.beginPath();

        if (
            obj.designerShape === "circle" ||
            obj.designerShape === "ellipse"
        ) {

            ctx.ellipse(
                WIDTH / 2,
                HEIGHT / 2,
                size.width / 2,
                size.height / 2,
                0,
                0,
                Math.PI * 2
            );

        } else {

            ctx.rect(
                (WIDTH - size.width) / 2,
                (HEIGHT - size.height) / 2,
                size.width,
                size.height
            );
        }

        ctx.fill();

        if (
            obj.strokeWidth > 0 &&
            typeof obj.stroke === "string"
        ) {

            ctx.strokeStyle = obj.stroke;
            ctx.lineWidth = Math.min(4, obj.strokeWidth);
            ctx.stroke();
        }
    }

    function getObjectThumbnail(obj) {

        const signature = objectSignature(obj);

        const source =
            obj.designerType === "image" ||
            obj.designerShape === "freeform"
                ? obj.getElement()
                : null;

        const previous = cache.get(obj);

        if (
            previous &&
            previous.signature === signature &&
            previous.source === source
        ) {
            return previous.url;
        }

        const surface = createSurface();
        const ctx = surface.getContext("2d");

        ctx.globalAlpha = obj.opacity ?? 1;

        try {

            if (obj.designerShape === "freeform") {

                drawImage(ctx, obj);

                // Nur vorhandene Bildpixel violett einfaerben.
                ctx.save();

                ctx.globalAlpha = 1;
                ctx.globalCompositeOperation = "source-in";
                ctx.fillStyle = "#9b69cf";
                ctx.fillRect(0, 0, WIDTH, HEIGHT);

                ctx.restore();

            } else if (obj.designerType === "image") {

                drawImage(ctx, obj);
            } else if (obj.designerType === "text") {
                ctx.save();

                ctx.translate(WIDTH / 2, HEIGHT / 2);

                ctx.scale(
                    obj.flipX ? -1 : 1,
                    obj.flipY ? -1 : 1
                );

                ctx.translate(-WIDTH / 2, -HEIGHT / 2);

                drawText(ctx, obj);

                ctx.restore();
            } else {
                drawShape(ctx, obj);
            }

            const url = surface.toDataURL("image/png");

            cache.set(obj, {
                signature,
                source,
                url
            });

            return url;

        } catch (error) {

            console.warn("Ebenenvorschau:", error);
            return null;
        }
    }

    function getBackgroundThumbnail() {

        const image = canvas.backgroundImage;

        const source = image
            ? image.getElement()
            : null;

        const signature = JSON.stringify([
            canvas.backgroundColor,
            designWidth,
            designHeight,
            image?.opacity,
            image?.width,
            image?.height,
            image?.scaleX,
            image?.scaleY,
            image?.left,
            image?.top
        ]);

        if (
            backgroundCache &&
            backgroundCache.signature === signature &&
            backgroundCache.source === source
        ) {
            return backgroundCache.url;
        }

        const surface = createSurface();
        const ctx = surface.getContext("2d");

        const size = fitSize(designWidth, designHeight);

        const x = (WIDTH - size.width) / 2;
        const y = (HEIGHT - size.height) / 2;

        ctx.save();

        ctx.beginPath();
        ctx.rect(x, y, size.width, size.height);
        ctx.clip();

        if (typeof canvas.backgroundColor === "string") {

            ctx.fillStyle = canvas.backgroundColor;
            ctx.fillRect(x, y, size.width, size.height);
        }

        if (image && source) {

            const sx = size.width / designWidth;
            const sy = size.height / designHeight;

            const w = image.width * image.scaleX;
            const h = image.height * image.scaleY;

            ctx.globalAlpha = image.opacity ?? 1;

            try {

                ctx.drawImage(
                    source,
                    x + (size.width - w * sx) / 2,
                    y + (size.height - h * sy) / 2,
                    w * sx,
                    h * sy
                );

            } catch (error) {

                console.warn("Hintergrundvorschau:", error);
            }
        }

        ctx.restore();

        try {

            const url = surface.toDataURL("image/png");

            backgroundCache = {
                signature,
                source,
                url
            };

            return url;

        } catch (error) {

            console.warn(error);
            return null;
        }
    }

    function createThumbnail(url) {

        const thumbnail = document.createElement("img");

        thumbnail.className = "layer-thumbnail";
        thumbnail.alt = "";
        thumbnail.draggable = false;

        if (url) thumbnail.src = url;

        return thumbnail;
    }

    function refreshThumbnails() {

        pending = false;

        if (inlineRenameActive || layerDragActive) return;

        const list = $("layers");

        for (const row of list.querySelectorAll(".layer-entry")) {

            const obj = row.layerObject;
            const button = row.querySelector(".layer-row");

            if (!obj || !button) continue;

            const url = getObjectThumbnail(obj);

            let thumbnail =
                button.querySelector(".layer-thumbnail");

            if (!thumbnail) {

                thumbnail = createThumbnail(url);

                const name = document.createElement("span");

                name.className = "layer-thumbnail-name";
                name.textContent = obj.designerName;

                button.classList.add("has-thumbnail");
                button.replaceChildren(thumbnail, name);

            } else if (
                url &&
                thumbnail.getAttribute("src") !== url
            ) {

                thumbnail.src = url;
            }
        }

        const background =
            list.querySelector(".layer-background");

        if (background) {

            const url = getBackgroundThumbnail();

            let thumbnail =
                background.querySelector(".layer-thumbnail");

            if (!thumbnail) {

                const symbol =
                    background.querySelector(".bg-layer-symbol");

                if (symbol) {
                    symbol.replaceWith(createThumbnail(url));
                }

            } else if (
                url &&
                thumbnail.getAttribute("src") !== url
            ) {

                thumbnail.src = url;
            }
        }
    }

    function scheduleThumbnails() {

        if (pending) return;

        pending = true;

        requestAnimationFrame(refreshThumbnails);
    }

    const originalUpdateLayers = updateLayers;

    updateLayers = function (...args) {

        const result = originalUpdateLayers.apply(this, args);

        scheduleThumbnails();

        return result;
    };

    // Erfasst auch direkte Eigenschaftsaenderungen.

    canvas.on("after:render", scheduleThumbnails);

    // Vorschauen nach dem Laden neuer Schriftarten erneuern.

    document.fonts.addEventListener("loadingdone", () => {

        for (const obj of canvas.getObjects()) {

            if (obj.designerType === "text") {
                cache.delete(obj);
            }
        }

        scheduleThumbnails();
    });

    scheduleThumbnails();

    console.log("Ebenen-Miniaturvorschauen bereit.");

})();
