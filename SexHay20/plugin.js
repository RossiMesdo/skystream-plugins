const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "SexHay20",
    cardSelectors: [".flw-item"],
    playerSelectors: ["#film-servers", ".film-servers"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: [".block_area-related .film_list-wrap"],
    searchPaths: ["/?s={query}&post_type=post", "/?s={query}", "/search?keyword={query}"]
});
