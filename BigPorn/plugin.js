const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "BigPorn",
    baseUrl: "https://bigporn.com",
    cardSelectors: [".thumb-block-small", ".ins-thumb-block-small"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: ["video", ".video-player", "#player", ".player", "[data-player]"],
    searchPaths: ["/search.php?q={query}"],
    filterRestrictedContent: true
});
