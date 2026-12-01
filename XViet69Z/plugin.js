const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "XViet69Z",
    baseUrl: "https://x.viet69z.sex",
    cardSelectors: [".item-movie"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    recommendationFallbackSelectors: ["a[rel='tag']"],
    playerSelectors: ["#video", ".video-server"],
    searchPaths: ["/?search={query}", "/?s={query}", "/search?q={query}"],
    filterRestrictedContent: true
});
