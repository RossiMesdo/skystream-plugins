(function() {
    const BASE_URL = manifest.baseUrl.replace(/\/+$/, "");
    const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:137.0) Gecko/20100101 Firefox/137.0";
    const HEADERS = {
        "User-Agent": USER_AGENT,
        "Referer": BASE_URL + "/"
    };

    const CATEGORIES = [
        { name: "Latest", path: "/new/", selector: "#list_videos_latest_videos_list_items" },
        { name: "Most Viewed", path: "/popular/", selector: "#list_videos_common_videos_list_items" },
        { name: "Top Rated", path: "/best/", selector: "#list_videos_common_videos_list_items" }
    ];

    function fixUrl(url) {
        if (!url) return "";
        if (url.startsWith("//")) return "https:" + url;
        if (url.startsWith("/")) return BASE_URL + url;
        return url;
    }

    function getMeta(doc, selector) {
        return doc.querySelector(selector)?.getAttribute("content")?.trim() || "";
    }

    function parseItems(doc, selector) {
        const container = doc.querySelector(selector);
        if (!container) return [];

        return Array.from(container.querySelectorAll(".item")).map(card => {
            const link = card.querySelector("a[href*='/watch/']");
            const title = link?.getAttribute("title")?.trim()
                || card.querySelector("strong.title")?.textContent?.trim();
            const url = fixUrl(link?.getAttribute("href") || "");
            const image = card.querySelector("img.thumb");
            const posterUrl = fixUrl(
                image?.getAttribute("data-original")
                || image?.getAttribute("data-webp")
                || image?.getAttribute("src")
                || ""
            );
            if (!title || !url || !posterUrl || posterUrl.startsWith("data:")) return null;

            return new MultimediaItem({
                title,
                url,
                posterUrl,
                type: "movie",
                isAdult: true,
                contentRating: "18+"
            });
        }).filter(Boolean);
    }

    async function getHome(cb) {
        try {
            const sections = await Promise.all(CATEGORIES.map(async category => {
                const response = await http_get(`${BASE_URL}${category.path}`, HEADERS);
                if (!response || response.status !== 200) {
                    throw new Error(`Unable to load ${category.name}`);
                }
                const items = parseItems(await parseHtml(response.body), category.selector);
                return [category.name, items];
            }));
            const data = {};
            sections.forEach(([name, items]) => {
                if (items.length) data[name] = items;
            });
            if (!Object.keys(data).length) throw new Error("No SE.video videos found");
            cb({ success: true, data });
        } catch (e) {
            cb({ success: false, errorCode: "HOME_ERROR", message: String(e?.message || e) });
        }
    }

    async function search(query, cb) {
        try {
            const cleanQuery = String(query || "").trim();
            if (!cleanQuery) return cb({ success: true, data: [] });

            const searchUrl = `${BASE_URL}/find/?q=${encodeURIComponent(cleanQuery)}`;
            const response = await http_get(searchUrl, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to search SE.video");
            }
            const items = parseItems(
                await parseHtml(response.body),
                "#list_videos_videos_list_search_result_items"
            );
            cb({ success: true, data: items });
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: String(e?.message || e) });
        }
    }

    async function load(url, cb) {
        try {
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to load video details");
            }
            const doc = await parseHtml(response.body);
            const title = doc.querySelector("h1")?.textContent?.trim()
                || doc.querySelector("title")?.textContent?.trim();
            const posterUrl = fixUrl(getMeta(doc, "meta[property='og:image']"));
            const description = getMeta(doc, "meta[name='description']");
            if (!title || !posterUrl) {
                throw new Error("Missing video title or poster");
            }
            const recommendations = parseItems(doc).filter(item => item.url !== url).slice(0, 20);

            cb({
                success: true,
                data: new MultimediaItem({
                    title,
                    url,
                    posterUrl,
                    description,
                    type: "movie",
                    isAdult: true,
                    contentRating: "18+",
                    recommendations: recommendations.length ? recommendations : undefined,
                    episodes: [
                        new Episode({
                            name: title,
                            url,
                            season: 1,
                            episode: 1,
                            posterUrl
                        })
                    ]
                })
            });
        } catch (e) {
            cb({ success: false, errorCode: "LOAD_ERROR", message: String(e?.message || e) });
        }
    }

    async function loadStreams(url, cb) {
        try {
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200 || !response.body) {
                throw new Error("Unable to load the video player");
            }

            const streams = [];
            const sourcePattern = /\b(video_(?:alt_)?url\d*)\s*:\s*(['"])([^'"]+)\2/gi;
            let match;
            while ((match = sourcePattern.exec(response.body)) !== null) {
                const streamUrl = match[3].replace(/\\\//g, "/").replace(/&amp;/g, "&");
                if (!/^https?:\/\//i.test(streamUrl) || !/\.mp4(?:[/?#]|$)/i.test(streamUrl)) continue;
                if (streams.some(stream => stream.url === streamUrl)) continue;

                const quality = Number(streamUrl.match(/_(\d{3,4})p\.mp4(?:[/?#]|$)/i)?.[1]) || 0;
                streams.push(new StreamResult({
                    url: streamUrl,
                    source: quality ? `SE.video ${quality}p` : "SE.video",
                    quality,
                    headers: { "Referer": url, "User-Agent": USER_AGENT }
                }));
            }

            streams.sort((a, b) => b.quality - a.quality);
            if (!streams.length) throw new Error("No MP4 streams found in the video player");
            cb({ success: true, data: streams });
        } catch (e) {
            cb({ success: false, errorCode: "STREAM_ERROR", message: String(e?.message || e) });
        }
    }

    globalThis.getHome = getHome;
    globalThis.search = search;
    globalThis.load = load;
    globalThis.loadStreams = loadStreams;
})();
