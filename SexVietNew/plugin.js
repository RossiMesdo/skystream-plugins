const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "SexVietNew",
    cardSelectors: [".video-block", ".post"],
    recommendationSelectors: [".related", "[class*='related']", "[id*='related']", "[class*='recommend']", "[id*='recommend']", "[class*='similar']", "[id*='similar']"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
