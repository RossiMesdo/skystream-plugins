const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "SexToiCo",
    cardSelectors: [".flw-item"],
    searchPaths: ["/?search={query}", "/?s={query}", "/search?keyword={query}"]
});
