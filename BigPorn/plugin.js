const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "BigPorn",
    baseUrl: "https://bigporn.com",
    cardSelectors: [".thumb-block-small", ".ins-thumb-block-small"],
    searchPaths: ["/search.php?q={query}"],
    filterRestrictedContent: true
});
