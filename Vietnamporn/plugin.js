const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "Vietnamporn",
    baseUrl: "https://vietnamporn.net",
    cardSelectors: [".thumb"],
    searchPaths: ["/xxxsearch/{query}.html"],
    filterRestrictedContent: true
});
