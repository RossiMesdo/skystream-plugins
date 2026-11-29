const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "SexHay20",
    cardSelectors: [".flw-item"],
    searchPaths: ["/?s={query}&post_type=post", "/?s={query}", "/search?keyword={query}"]
});
