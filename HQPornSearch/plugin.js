const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "HQ Porn Search",
    baseUrl: "https://hqpornsearch.com",
    cardSelectors: [".itm"],
    searchRequests: [{ method: "post", path: "/search/", fieldName: "sq" }],
    filterRestrictedContent: true
});
