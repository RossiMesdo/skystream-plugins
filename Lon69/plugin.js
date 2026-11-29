const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "Lon69",
    cardSelectors: [".video-item", ".post"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
