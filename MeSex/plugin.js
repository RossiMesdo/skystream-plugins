const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "MeSex",
    baseUrl: "https://mesex.tv",
    cardSelectors: [".video-item"],
    searchPaths: ["/?s={query}", "/search?q={query}", "/search?query={query}"],
    filterRestrictedContent: true
});
