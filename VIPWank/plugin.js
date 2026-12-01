const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "VIPWank",
    baseUrl: "https://vipwank.com",
    cardSelectors: [".item"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: [".player", "#player", ".video-player", ".vplayer", ".video-container", "video"],
    searchRequests: [{ method: "post", path: "/search/", fieldName: "sq" }],
    searchPaths: ["/search/?sq={query}"],
    filterRestrictedContent: true
});
