const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "XViet",
    cardSelectors: [".entry-video"],
    searchPaths: ["/search?q={query}", "/?s={query}"]
});
