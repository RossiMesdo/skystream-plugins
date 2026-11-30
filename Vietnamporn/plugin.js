const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "Vietnamporn",
    baseUrl: "https://vietnamporn.net",
    cardSelectors: [".thumb"],
    playerSelectors: ["video", ".video-player", "#player", ".player", ".video-container"],
    searchPaths: ["/xxxsearch/{query}.html"],
    filterRestrictedContent: true
});
