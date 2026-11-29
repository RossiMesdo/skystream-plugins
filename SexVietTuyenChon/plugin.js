const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "SexVietTuyenChon",
    baseUrl: "https://sexviettuyenchon.com",
    cardSelectors: [".item-movie"],
    searchPaths: ["/?search={query}", "/search?q={query}"],
    filterRestrictedContent: true
});
