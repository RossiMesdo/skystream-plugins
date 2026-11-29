const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "ClipVN",
    cardSelectors: [".loop-video", ".thumb-block"],
    searchPaths: ["/?s={query}", "/search?q={query}"]
});
