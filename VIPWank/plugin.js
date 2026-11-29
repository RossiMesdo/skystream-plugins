const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "VIPWank",
    baseUrl: "https://vipwank.com",
    cardSelectors: [".item"],
    searchRequests: [{ method: "post", path: "/search/", fieldName: "sq" }],
    searchPaths: ["/search/?sq={query}"],
    filterRestrictedContent: true
});
