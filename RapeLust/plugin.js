(function() {
    const BASE_URL = manifest.baseUrl.replace(/\/+$/, "");
    const HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:137.0) Gecko/20100101 Firefox/137.0",
        "Referer": BASE_URL + "/"
    };
    const CATEGORIES = [
        { name: "Latest", url: BASE_URL + "/" },
        { name: "Most Viewed", url: BASE_URL + "/?sortby=post_views_count" },
        { name: "Top Rated", url: BASE_URL + "/?sortby=votes_count" }
    ];

    function fixUrl(url) {
        if (!url) return "";
        if (url.startsWith("//")) return "https:" + url;
        if (url.startsWith("/")) return BASE_URL + url;
        return url;
    }

    function makePageUrl(path, page) {
        const absolute = fixUrl(path || "/");
        const queryIndex = absolute.indexOf("?");
        const pathname = queryIndex < 0 ? absolute : absolute.slice(0, queryIndex);
        const query = queryIndex < 0 ? "" : absolute.slice(queryIndex);
        const relativePath = pathname.slice(BASE_URL.length);
        if (page <= 1) return /\/page\/$/i.test(relativePath) ? BASE_URL : absolute;
        const pagePath = /\/page\/$/i.test(relativePath)
            ? relativePath + page + "/"
            : (relativePath.replace(/\/+$/, "") || "") + `/page/${page}/`;
        return BASE_URL + pagePath + query;
    }

    function parseItems(doc) {
        return Array.from(doc.querySelectorAll("div.videoPost")).map(card => {
            const link = card.querySelector("a.videoLink");
            const title = link?.textContent?.trim() || link?.getAttribute("title")?.trim();
            const url = fixUrl(link?.getAttribute("href") || "");
            const image = card.querySelector("img.thumb_small");
            const posterUrl = fixUrl(image?.getAttribute("src") || "");
            if (!title || !url || !posterUrl) return null;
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
                const response = await http_get(category.url, HEADERS);
                if (!response || response.status !== 200) {
                    throw new Error(`Unable to load ${category.name}`);
                }
                return [category.name, parseItems(await parseHtml(response.body))];
            }));
            const data = {};
            sections.forEach(([name, items]) => {
                if (items.length) data[name] = items;
            });
            if (!Object.keys(data).length) throw new Error("No videos found");
            cb({ success: true, data });
        } catch (e) {
            cb({ success: false, errorCode: "HOME_ERROR", message: e.message });
        }
    }

    async function getMainPage(page, request, cb) {
        try {
            const url = makePageUrl(request?.data || "/", page);
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to load video page");
            }
            const items = parseItems(await parseHtml(response.body));
            cb({
                success: true,
                data: {
                    items: [{ name: "Videos", list: items, isHorizontalImages: true }],
                    hasNext: items.length > 0
                }
            });
        } catch (e) {
            cb({ success: false, errorCode: "MAINPAGE_ERROR", message: e.message });
        }
    }

    async function search(query, cb) {
        try {
            const url = `${BASE_URL}/?s=${encodeURIComponent(query)}`;
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to search RapeLust");
            }
            cb({ success: true, data: parseItems(await parseHtml(response.body)) });
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: e.message });
        }
    }

    async function load(url, cb) {
        try {
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to load video details");
            }
            const doc = await parseHtml(response.body);
            const title = doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.split(" - ")[0]?.trim();
            const posterUrl = fixUrl(doc.querySelector("meta[property='og:image']")?.getAttribute("content") || "");
            const description = doc.querySelector("meta[name='description']")?.getAttribute("content")?.trim() || "";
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
                    type: "movie",
                    isAdult: true,
                    contentRating: "18+",
                    description,
                    recommendations: recommendations.length ? recommendations : undefined,
                    episodes: [new Episode({ name: title, url, season: 1, episode: 1 })]
                })
            });
        } catch (e) {
            cb({ success: false, errorCode: "LOAD_ERROR", message: e.message });
        }
    }

    async function loadStreams(url, cb) {
        try {
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to load the video page");
            }
            const doc = await parseHtml(response.body);
            const player = doc.querySelector("#theVideo [data-item]");
            const rawConfig = player?.getAttribute("data-item");
            if (!rawConfig) throw new Error("Video source was not found");
            const config = JSON.parse(rawConfig.replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
            const streams = (config.sources || []).filter(source =>
                source?.src && /^https?:\/\//i.test(source.src)
            ).map(source => new StreamResult({
                url: source.src,
                source: "RapeLust",
                quality: "Auto",
                headers: { ...HEADERS, "Referer": url }
            }));
            if (!streams.length) throw new Error("No playable video source was found");
            cb({ success: true, data: streams });
        } catch (e) {
            cb({ success: false, errorCode: "STREAM_ERROR", message: e.message });
        }
    }

    globalThis.getHome = getHome;
    globalThis.getMainPage = getMainPage;
    globalThis.search = search;
    globalThis.load = load;
    globalThis.loadStreams = loadStreams;
})();
