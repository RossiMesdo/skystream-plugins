const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "Vietnamporn",
    baseUrl: "https://vietnamporn.net",
    cardSelectors: [".thumb"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: ["video", ".video-player", "#player", ".player", ".video-container"],
    searchPaths: ["/xxxsearch/{query}.html"],
    filterRestrictedContent: true
});
