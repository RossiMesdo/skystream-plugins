const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "XVietnamese",
    baseUrl: "https://xvietnamese.com",
    homePath: "/new-porn/",
    cardSelectors: [".hd_thumb"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: [".player", "#player", ".video-player", ".video-container", "video"],
    searchRequests: [{ method: "post", path: "/xxx", fieldName: "search" }],
    searchPaths: ["/xxx?search={query}", "/search?q={query}"],
    filterRestrictedContent: true
});
