const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "XViet",
    cardSelectors: [".entry-video"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationFallbackSelectors: ["a[rel='tag']"],
    searchPaths: ["/search?q={query}", "/?s={query}"]
});
