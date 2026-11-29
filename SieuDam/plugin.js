const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "SieuDam",
    cardSelectors: [".loop-video", ".thumb-block", ".video-block"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
