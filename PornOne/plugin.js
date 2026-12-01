const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "PornOne",
    baseUrl: "https://pornone.com",
    cardSelectors: [".videocard"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: ["video", ".video-player", "#player", ".player", "[data-player]"],
    searchPaths: ["/search?q={query}"],
    filterRestrictedContent: true
});
