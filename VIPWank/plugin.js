const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "VIPWank",
    baseUrl: "https://vipwank.com",
    cardSelectors: [".item"],
    playerSelectors: [".player", "#player", ".video-player", ".vplayer", ".video-container", "video"],
    searchRequests: [{ method: "post", path: "/search/", fieldName: "sq" }],
    searchPaths: ["/search/?sq={query}"],
    filterRestrictedContent: true
});
