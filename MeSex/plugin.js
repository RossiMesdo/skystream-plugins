const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "MeSex",
    baseUrl: "https://mesex.tv",
    cardSelectors: [".video-item"],
    playerSelectors: [".video-player"],
    searchPaths: ["/?s={query}", "/search?q={query}", "/search?query={query}"],
    filterRestrictedContent: true
});
