import { B as h } from "./runtime-core.esm-bundler-DTnvIjeT.js";

export default {
    name: "AdminPhotoboothDesignerPage",

    render() {
        return h("div", {
            style: {
                width: "100%",
                height: "calc(100dvh - 65px)",
                overflow: "hidden"
            }
        }, [
            h("iframe", {
                src: "/photobooth-designer/",
                title: "Photobooth Designer",
                style: {
                    display: "block",
                    width: "100%",
                    height: "100%",
                    border: "none"
                }
            })
        ]);
    }
};
