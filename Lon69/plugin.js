const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "Lon69",
    cardSelectors: [".video-item", ".post"],
    playerSelectors: [".vlxx-crl-player.vlxx-facade"],
    includePlayerDataSrc: true,
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: ["aside.related_single"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
