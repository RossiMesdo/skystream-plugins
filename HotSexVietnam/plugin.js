const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "HotSexVietnam",
    baseUrl: "https://hotsexvietnam.com",
    cardSelectors: [".item-movie"],
    playerSelectors: [".video-player", "#video-player", "#video", ".video-server"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: [".box-popular"],
    searchPaths: ["/?search={query}", "/search?q={query}"],
    playerApi: {
        path: "/api/player",
        idSelector: "[data-video-id]",
        idAttribute: "data-video-id",
        serverSelector: "[data-server-id]",
        serverAttribute: "data-server-id",
        defaultServer: "1"
    },
    filterRestrictedContent: true
});
