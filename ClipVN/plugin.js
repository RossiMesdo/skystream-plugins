const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "ClipVN",
    cardSelectors: [".loop-video", ".thumb-block"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: [".under-video-block .videos-list"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
