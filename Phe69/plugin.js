const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "Phe69",
    cardSelectors: [".video-block", ".post"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
