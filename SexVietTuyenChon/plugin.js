const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "SexVietTuyenChon",
    baseUrl: "https://sexviettuyenchon.com",
    cardSelectors: [".item-movie"],
    playerSelectors: ["#video", ".video-server", ".player", ".video-player"],
    searchPaths: ["/?search={query}", "/search?q={query}"],
    filterRestrictedContent: true
});
