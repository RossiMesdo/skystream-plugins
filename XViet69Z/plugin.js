const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "XViet69Z",
    baseUrl: "https://x.viet69z.sex",
    cardSelectors: [".item-movie"],
    searchPaths: ["/?search={query}", "/?s={query}", "/search?q={query}"],
    filterRestrictedContent: true
});
