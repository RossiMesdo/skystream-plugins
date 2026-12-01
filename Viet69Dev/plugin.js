const { installAdultOnlySite } = require("../lib/latest-vietnamese-adult-site.js");

installAdultOnlySite({
    name: "Viet69Dev",
    cardSelectors: [".item-movie", "li.item-movie"],
    playerSelectors: [".video-player", "#video", ".video-server"],
    videoObjectMicrodata: true,
    skipPlayerScripts: true,
    recommendationSelectors: [".box-popular"],
    searchPaths: ["/?s={query}", "/search?q={query}", "/search?keyword={query}"],
    playerApi: {
        path: "/api/player",
        idSelector: "#video[data-video-id]",
        idAttribute: "data-video-id",
        serverSelector: ".video-server[data-server-id]",
        serverAttribute: "data-server-id",
        defaultServer: "1"
    }
});
