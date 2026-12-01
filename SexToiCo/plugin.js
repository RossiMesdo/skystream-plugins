const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "SexToiCo",
    cardSelectors: [".flw-item"],
    playerSelectors: ["#film-servers", ".film-servers", "#watch-block"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: [".block_area-related .film_list-wrap"],
    searchPaths: ["/?search={query}", "/?s={query}", "/search?keyword={query}"]
});
