const { installAdultOnlySite } = require("../lib/adult-only-site.js");

installAdultOnlySite({
    name: "HotSexVietnam",
    baseUrl: "https://hotsexvietnam.com",
    cardSelectors: [".item-movie"],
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
