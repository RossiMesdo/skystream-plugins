const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "SexVietTuyenChon",
    baseUrl: "https://sexviettuyenchon.com",
    cardSelectors: [".item-movie"],
    playerSelectors: ["#video", ".video-server", ".player", ".video-player"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: [".box-popular"],
    searchPaths: ["/?search={query}", "/search?q={query}"],
    playerApi: {
        path: "/api/player",
        idSelector: "#video[data-video-id]",
        idAttribute: "data-video-id",
        serverSelector: ".video-server[data-server-id]",
        serverAttribute: "data-server-id",
        defaultServer: "1"
    },
    filterRestrictedContent: true
});
