(function() {
    const BASE_URL = manifest.baseUrl.replace(/\/+$/, "");
    const TURNSTILE_SITE_KEY = "0x4AAAAAABRPfOcBt9TNRWdd";
    const HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:137.0) Gecko/20100101 Firefox/137.0",
        "Referer": BASE_URL + "/"
    };
    const CATEGORIES = [
        { name: "New Videos", url: BASE_URL + "/" },
        { name: "Hot JAV Movies", url: BASE_URL + "/hot-jav-movies/" },
        { name: "JAV Uncensored", url: BASE_URL + "/jav-uncensored/" }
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
        return Array.from(doc.querySelectorAll(".item.post")).map(card => {
            const link = card.querySelector('a[href*="/video/"]');
            const title = link?.textContent?.trim() || link?.getAttribute("title")?.trim();
            const url = fixUrl(link?.getAttribute("href") || "");
            const image = card.querySelector("img.wp-post-image") || card.querySelector("img");
            const posterUrl = fixUrl(
                image?.getAttribute("data-src")
                || image?.getAttribute("data-lazy-src")
                || image?.getAttribute("src")
                || ""
            );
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
                throw new Error("Unable to search JavOpen");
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
            const title = doc.querySelector("h1")?.textContent?.trim()
                || doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.split(" - ")[0]?.trim();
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
            if (!/^https:\/\/(?:www\.)?javopen\.co\/video\//i.test(url)) {
                throw new Error("Invalid JavOpen video URL");
            }
            await solveCaptcha(TURNSTILE_SITE_KEY, url);
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to load the verified video page");
            }
            const doc = await parseHtml(response.body);
            const tapeUrls = new Set([url]);
            doc.querySelectorAll(".pagination.post-tape a[href]").forEach(link => {
                tapeUrls.add(new URL(link.getAttribute("href"), url).href);
            });

            const failures = [];
            const resolved = await Promise.all(Array.from(tapeUrls).map(async tapeUrl => {
                try {
                    const tapeResponse = tapeUrl === url
                        ? response
                        : await http_get(tapeUrl, { ...HEADERS, "Referer": url });
                    if (!tapeResponse || tapeResponse.status !== 200) {
                        throw new Error(`HTTP ${tapeResponse?.status || "?"}`);
                    }

                    const tapeDoc = await parseHtml(tapeResponse.body);
                    const payload = tapeDoc.querySelector("#raw-payload")?.textContent?.trim();
                    if (!payload) throw new Error("missing embed");
                    const iframe = atob(payload).match(/<iframe\b[^>]*\bsrc=["']([^"']+)["']/i);
                    if (!iframe?.[1]) throw new Error("missing iframe");
                    const embedUrl = new URL(iframe[1], tapeUrl).href;
                    const host = new URL(embedUrl).hostname.toLowerCase();

                    if (host === "vids.st" || host.endsWith(".vids.st")) {
                        const embedResponse = await http_get(embedUrl, { ...HEADERS, "Referer": tapeUrl });
                        if (!embedResponse || embedResponse.status !== 200) {
                            throw new Error(`VIDS.ST HTTP ${embedResponse?.status || "?"}`);
                        }
                        const match = embedResponse.body.match(/\bconst\s+url\s*=\s*["']([^"']+\.mp4[^"']*)["']/i);
                        if (!match) throw new Error("VIDS.ST MP4 URL not found");
                        let videoUrl;
                        try {
                            videoUrl = JSON.parse(`"${match[1]}"`);
                        } catch (_) {
                            videoUrl = match[1].replace(/\\\//g, "/");
                        }
                        if (!/^https:\/\/(?:www\.)?vids\.st\/storage\//i.test(videoUrl)) {
                            throw new Error("VIDS.ST returned an unexpected media URL");
                        }
                        return [new StreamResult({
                            url: videoUrl,
                            source: "JavOpen - VIDS.ST",
                            quality: "Auto",
                            headers: {
                                "Referer": embedUrl,
                                "User-Agent": HEADERS["User-Agent"]
                            }
                        })];
                    }

                    if (typeof loadExtractor !== "function") {
                        throw new Error("SkyStream's video extractor is unavailable");
                    }
                    const extracted = await loadExtractor(embedUrl);
                    const streams = Array.isArray(extracted) ? extracted.filter(stream => stream?.url).map(stream =>
                        new StreamResult({
                            url: stream.url,
                            source: `JavOpen - ${host}`,
                            quality: stream.quality || "Auto",
                            headers: {
                                ...(stream.headers || {}),
                                "Referer": embedUrl,
                                "User-Agent": HEADERS["User-Agent"]
                            }
                        })
                    ) : [];
                    if (!streams.length) throw new Error("extractor returned no playable streams");
                    return streams;
                } catch (e) {
                    failures.push(`${tapeUrl}: ${String(e?.message || e)}`);
                    return [];
                }
            }));

            const uniqueStreams = new Map();
            resolved.flat().forEach(stream => {
                if (stream?.url && !uniqueStreams.has(stream.url)) uniqueStreams.set(stream.url, stream);
            });
            const streams = Array.from(uniqueStreams.values());
            if (!streams.length) {
                throw new Error(`No playable source found. ${failures.slice(0, 4).join("; ")}`);
            }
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
