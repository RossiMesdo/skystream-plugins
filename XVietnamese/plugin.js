const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "XVietnamese",
    baseUrl: "https://xvietnamese.com",
    cardSelectors: [".hd_thumb"],
    searchRequests: [{ method: "post", path: "/xxx", fieldName: "search" }],
    searchPaths: ["/xxx?search={query}", "/search?q={query}"],
    filterRestrictedContent: true
});
