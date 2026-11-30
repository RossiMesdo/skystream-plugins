const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "PornOne",
    baseUrl: "https://pornone.com",
    cardSelectors: [".videocard"],
    playerSelectors: ["video", ".video-player", "#player", ".player", "[data-player]"],
    searchPaths: ["/search?q={query}"],
    filterRestrictedContent: true
});
