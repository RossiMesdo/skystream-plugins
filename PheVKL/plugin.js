const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "PheVKL",
    cardSelectors: [".video-preview-item", ".thumb-block"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
