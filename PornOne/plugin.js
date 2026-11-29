const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "PornOne",
    baseUrl: "https://pornone.com",
    cardSelectors: [".videocard"],
    searchPaths: ["/search?q={query}"],
    filterRestrictedContent: true
});
