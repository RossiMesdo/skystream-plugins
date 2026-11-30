const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "HQ Porn Search",
    baseUrl: "https://hqpornsearch.com",
    cardSelectors: [".itm"],
    playerSelectors: ["#player", ".player", ".video-player", "video", "[data-player]"],
    searchRequests: [{ method: "post", path: "/search/", fields: ["sq", "pq", "search"] }],
    unwrapQueryParam: "ru",
    filterRestrictedContent: true
});
