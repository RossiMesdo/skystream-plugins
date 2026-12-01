const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "SexVietNew",
    cardSelectors: [".video-block", ".post"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
