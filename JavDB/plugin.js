(function () {
    const BASE_URL = manifest.baseUrl.replace(/\/+$/, "");
    const HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0 Safari/537.36",
        "Referer": BASE_URL + "/",
        "Accept-Language": "zh-CN,zh;q=0.9,ja;q=0.8,en;q=0.7"
    };
    const CATEGORIES = [
        { name: "Latest", url: BASE_URL + "/" },
        { name: "Daily Ranking", url: BASE_URL + "/rankings/movies?p=daily&t=censored" },
        { name: "Release Date", url: BASE_URL + "/?vft=1&vst=1" }
    ];

    function fixUrl(url, baseUrl = BASE_URL) {
        if (!url) return "";
        try {
            return new URL(url, baseUrl).href;
        } catch (_) {
            return "";
        }
    }

    function parseItems(doc) {
        return Array.from(doc.querySelectorAll(".movie-list .item")).map(card => {
            const link = card.querySelector('a.box[href*="/v/"]');
            const url = fixUrl(link?.getAttribute("href"));
            const title = card.querySelector(".video-title")?.textContent?.trim().replace(/\s+/g, " ")
                || link?.getAttribute("title")?.trim();
            const posterUrl = fixUrl(card.querySelector(".cover img")?.getAttribute("src"));
            if (!url || !title || !posterUrl) return null;
            return new MultimediaItem({
                title,
                url,
                posterUrl,
                type: "movie",
                playbackPolicy: "torrent",
                isAdult: true,
                contentRating: "18+"
            });
        }).filter(Boolean);
    }

    function getVideoPageUrl(url) {
        const pageUrl = fixUrl(url);
        const parsedUrl = new URL(pageUrl);
        if (parsedUrl.origin !== new URL(BASE_URL).origin || !/^\/v\/[A-Za-z0-9]+\/?$/i.test(parsedUrl.pathname)) {
            throw new Error("Invalid JavDB video URL");
        }
        return pageUrl;
    }

    function buildPageUrl(path, page) {
        const url = new URL(path || "/", BASE_URL);
        if (page > 1) url.searchParams.set("page", String(page));
        return url.href;
    }

    async function getHome(cb) {
        try {
            const sections = await Promise.all(CATEGORIES.map(async category => {
                const response = await http_get(category.url, HEADERS);
                if (!response || response.status !== 200) {
                    throw new Error(`JavDB ${category.name} returned HTTP ${response?.status || "?"}`);
                }
                return [category.name, parseItems(await parseHtml(response.body))];
            }));
            const data = {};
            sections.forEach(([name, items]) => {
                if (items.length) data[name] = items;
            });
            if (!Object.keys(data).length) throw new Error("No JavDB videos found");
            cb({ success: true, data });
        } catch (e) {
            cb({ success: false, errorCode: "HOME_ERROR", message: String(e?.message || e) });
        }
    }

    async function getMainPage(page, request, cb) {
        try {
            const url = buildPageUrl(request?.data || "/", page);
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error(`JavDB returned HTTP ${response?.status || "?"}`);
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
            cb({ success: false, errorCode: "MAINPAGE_ERROR", message: String(e?.message || e) });
        }
    }

    async function search(query, cb) {
        try {
            const url = new URL("/search", BASE_URL);
            url.searchParams.set("q", query);
            const response = await http_get(url.href, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error(`JavDB search returned HTTP ${response?.status || "?"}`);
            }
            cb({ success: true, data: parseItems(await parseHtml(response.body)) });
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: String(e?.message || e) });
        }
    }

    function getInfoValue(doc, label) {
        const block = Array.from(doc.querySelectorAll(".movie-panel-info .panel-block")).find(element =>
            element.querySelector("strong")?.textContent?.includes(label)
        );
        return block?.querySelector(".value")?.textContent?.trim() || "";
    }

    async function load(url, cb) {
        try {
            const pageUrl = getVideoPageUrl(url);
            const response = await http_get(pageUrl, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error(`JavDB returned HTTP ${response?.status || "?"}`);
            }
            const doc = await parseHtml(response.body);
            const code = doc.querySelector(".movie-panel-info .copy-to-clipboard")?.getAttribute("data-clipboard-text")?.trim();
            const videoTitle = doc.querySelector("h2.title .current-title")?.textContent?.trim();
            const title = [code, videoTitle].filter(Boolean).join(" ");
            const posterUrl = fixUrl(
                doc.querySelector(".video-cover")?.getAttribute("src")
                || doc.querySelector("meta[property='og:image']")?.getAttribute("content")
            );
            if (!title || !posterUrl) throw new Error("JavDB video details were incomplete");

            const date = getInfoValue(doc, "日期");
            const year = Number.parseInt(date.slice(0, 4), 10);
            const duration = Number.parseInt(getInfoValue(doc, "時長"), 10);
            const recommendations = parseItems(doc).filter(item => item.url !== pageUrl).slice(0, 20);
            cb({
                success: true,
                data: new MultimediaItem({
                    title,
                    url: pageUrl,
                    posterUrl,
                    type: "movie",
                    playbackPolicy: "torrent",
                    year: Number.isFinite(year) ? year : undefined,
                    duration: Number.isFinite(duration) ? duration : undefined,
                    isAdult: true,
                    contentRating: "18+",
                    recommendations: recommendations.length ? recommendations : undefined,
                    episodes: [new Episode({
                        name: title,
                        url: pageUrl,
                        season: 1,
                        episode: 1,
                        posterUrl,
                        playbackPolicy: "torrent"
                    })]
                })
            });
        } catch (e) {
            cb({ success: false, errorCode: "LOAD_ERROR", message: String(e?.message || e) });
        }
    }

    async function loadStreams(url, cb) {
        try {
            const pageUrl = getVideoPageUrl(url);
            const response = await http_get(pageUrl, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error(`JavDB returned HTTP ${response?.status || "?"}`);
            }
            const doc = await parseHtml(response.body);
            const seen = new Set();
            const streams = Array.from(doc.querySelectorAll("#magnets-content .magnet-name a[href^='magnet:']"))
                .map(link => {
                    const magnetUrl = link.getAttribute("href");
                    if (!magnetUrl || seen.has(magnetUrl)) return null;
                    seen.add(magnetUrl);
                    const name = link.querySelector(".name")?.textContent?.trim()
                        || link.getAttribute("title")?.trim()
                        || "Torrent";
                    const tags = link.querySelector(".tags")?.textContent?.trim().replace(/\s+/g, " ");
                    const size = link.querySelector(".meta")?.textContent?.trim().replace(/\s+/g, " ");
                    return new StreamResult({
                        url: magnetUrl,
                        source: `JavDB - ${[name, tags, size].filter(Boolean).join(" | ")}`.slice(0, 160)
                    });
                }).filter(Boolean);
            if (!streams.length) throw new Error("No JavDB magnet links found for this video");
            cb({ success: true, data: streams });
        } catch (e) {
            cb({ success: false, errorCode: "STREAM_ERROR", message: String(e?.message || e) });
        }
    }

    globalThis.getHome = getHome;
    globalThis.getMainPage = getMainPage;
    globalThis.search = search;
    globalThis.load = load;
    globalThis.loadStreams = loadStreams;
})();
