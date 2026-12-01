const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "MeSex",
    baseUrl: "https://mesex.tv",
    cardSelectors: [".video-item"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: [".video-player"],
    searchPaths: ["/?s={query}", "/search?q={query}", "/search?query={query}"],
    filterRestrictedContent: true
});
