(function() {
    const BASE_URL = manifest.baseUrl;
    const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:137.0) Gecko/20100101 Firefox/137.0";
    const HEADERS = {
        "User-Agent": USER_AGENT,
        "Referer": BASE_URL + "/"
    };
    const MAX_HOME_PAGES = 5;
    const SEARCH_PAGES = 5;
    let videoSitemapCache = null;
    let videoSitemapCacheAt = 0;
    let videoSitemapPromise = null;

    const CATEGORIES = [
        { name: "Hot Videos", path: "/", maxPages: 1 },
        { name: "New Videos", path: "/video/", maxPages: MAX_HOME_PAGES },
        { name: "Best Videos", path: "/best/", maxPages: MAX_HOME_PAGES }
    ];

    function fixUrl(url) {
        if (!url) return "";
        if (url.startsWith("//")) return "https:" + url;
        if (url.startsWith("/")) return BASE_URL + url;
        return url;
    }

    function makeItem(title, url, posterUrl, extra) {
        if (!title || !url || !posterUrl) return null;
        return new MultimediaItem({
            title,
            url,
            posterUrl,
            type: "movie",
            isAdult: true,
            contentRating: "18+",
            ...(extra || {})
        });
    }

    function parseItem(card) {
        const link = fixUrl(card.getAttribute("href") || "");
        const title = card.querySelector(".video-title")?.textContent?.trim()
            || card.getAttribute("aria-label")?.trim();
        const poster = fixUrl(card.querySelector("img.video-poster")?.getAttribute("src") || "");
        return makeItem(title, link, poster);
    }

    function parseItems(doc) {
        return Array.from(doc.querySelectorAll("a.video-item")).map(parseItem).filter(Boolean);
    }

    function getMeta(doc, selector) {
        return doc.querySelector(selector)?.getAttribute("content")?.trim() || "";
    }

    function makePageUrl(path, page) {
        return `${BASE_URL}${path}${page > 1 ? `page-${page}` : ""}`;
    }

    async function getHome(cb) {
        try {
            const sections = await Promise.all(CATEGORIES.map(async category => {
                const response = await http_get(makePageUrl(category.path, 1), HEADERS);
                if (!response || response.status !== 200) {
                    throw new Error(`Unable to load ${category.name}`);
                }
                const firstPage = await parseHtml(response.body);
                const items = parseItems(firstPage);
                const totalPages = Number.parseInt(
                    firstPage.querySelector(".inputNumber_nav")?.getAttribute("max") || "1",
                    10
                );
                const pageLimit = Number.isFinite(totalPages)
                    ? Math.min(category.maxPages, Math.max(1, totalPages))
                    : 1;
                const additionalPages = await Promise.all(
                    Array.from({ length: pageLimit - 1 }, (_, index) => index + 2).map(async page => {
                        const pageResponse = await http_get(makePageUrl(category.path, page), HEADERS);
                        if (!pageResponse || pageResponse.status !== 200) {
                            throw new Error(`Unable to load ${category.name} page ${page}`);
                        }
                        return parseItems(await parseHtml(pageResponse.body));
                    })
                );
                const seen = new Set(items.map(item => item.url));
                additionalPages.flat().forEach(item => {
                    if (!seen.has(item.url)) {
                        seen.add(item.url);
                        items.push(item);
                    }
                });
                return [category.name, items];
            }));
            const data = {};
            sections.forEach(([name, items]) => {
                data[name] = items;
            });
            cb({ success: true, data });
        } catch (e) {
            cb({ success: false, errorCode: "SITE_OFFLINE", message: e.message });
        }
    }

    function getSiteVideoUrl(href) {
        if (!href) return "";
        const direct = href.match(/https?:\/\/(?:www\.)?memojav\.(?:org|com)\/video\/[a-z0-9-]+/i);
        if (direct) return direct[0];
        const relative = href.match(/^\/video\/[a-z0-9-]+/i);
        return relative ? BASE_URL + relative[0] : "";
    }

    function decodeXmlText(value) {
        return String(value || "")
            .replace(/&quot;/g, "\"")
            .replace(/&apos;/g, "'")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&#(\d+);/g, (_, code) => {
                const point = Number(code);
                return point <= 0x10ffff ? String.fromCodePoint(point) : "";
            })
            .replace(/&#x([0-9a-f]+);/gi, (_, code) => {
                const point = Number.parseInt(code, 16);
                return point <= 0x10ffff ? String.fromCodePoint(point) : "";
            })
            .replace(/&amp;/g, "&");
    }

    async function getVideoSitemap() {
        if (videoSitemapCache && Date.now() - videoSitemapCacheAt < 15 * 60 * 1000) {
            return videoSitemapCache;
        }
        if (!videoSitemapPromise) {
            videoSitemapPromise = (async () => {
                const response = await http_get(`${BASE_URL}/render_video_sitemap.xml`, {
                    ...HEADERS,
                    "Accept": "application/xml,text/xml;q=0.9,*/*;q=0.8"
                });
                if (!response || response.status !== 200 || !response.body) {
                    throw new Error("Unable to load MemoJav video sitemap");
                }

                const videos = [];
                const entryPattern = /<url\b[^>]*>([\s\S]*?)<\/url>/gi;
                let entry;
                while ((entry = entryPattern.exec(response.body)) !== null) {
                    const loc = entry[1].match(/<loc\b[^>]*>([\s\S]*?)<\/loc>/i)?.[1];
                    const titleText = entry[1].match(/<video:title\b[^>]*>([\s\S]*?)<\/video:title>/i)?.[1];
                    const posterText = entry[1].match(/<video:thumbnail_loc\b[^>]*>([\s\S]*?)<\/video:thumbnail_loc>/i)?.[1];
                    if (!loc || !titleText || !posterText) continue;

                    const url = getSiteVideoUrl(decodeXmlText(loc).trim());
                    const title = decodeXmlText(titleText).trim();
                    const posterUrl = fixUrl(decodeXmlText(posterText).trim());
                    if (!url || !title || !posterUrl) continue;

                    const descriptionText = entry[1].match(/<video:description\b[^>]*>([\s\S]*?)<\/video:description>/i)?.[1];
                    videos.push({
                        url,
                        title,
                        posterUrl,
                        normalizedTitle: normalizeSearchText(title),
                        searchText: normalizeSearchText(`${title} ${decodeXmlText(descriptionText || "")}`)
                    });
                }
                if (!videos.length) throw new Error("MemoJav video sitemap contained no videos");
                return videos;
            })();
        }

        try {
            videoSitemapCache = await videoSitemapPromise;
            videoSitemapCacheAt = Date.now();
            return videoSitemapCache;
        } finally {
            videoSitemapPromise = null;
        }
    }

    async function searchVideoSitemap(query) {
        const needle = normalizeSearchText(query);
        const terms = needle.split(/\s+/).filter(Boolean);
        if (!terms.length) return [];

        const videos = await getVideoSitemap();
        const matches = [];
        videos.forEach((video, index) => {
            if (!terms.every(term => video.searchText.includes(term))) return;
            const titleMatches = terms.every(term => video.normalizedTitle.includes(term));
            const score = video.normalizedTitle === needle
                ? 0
                : video.normalizedTitle.includes(needle)
                    ? 1
                    : titleMatches ? 2 : 3;
            matches.push({ video, index, score });
        });
        matches.sort((a, b) => a.score - b.score || a.index - b.index);
        return matches.slice(0, 40).map(({ video }) =>
            makeItem(video.title, video.url, video.posterUrl)
        ).filter(Boolean);
    }

    async function makeSearchItemFromPage(url, fallbackTitle) {
        const page = await http_get(url, HEADERS);
        if (!page || page.status !== 200) return null;
        const detail = await parseHtml(page.body);
        const title = detail.querySelector("h1")?.textContent?.trim()
            || getMeta(detail, "meta[property='og:title']")
            || fallbackTitle;
        const poster = fixUrl(
            getMeta(detail, "meta[property='og:image']")
            || detail.querySelector("img.video-poster")?.getAttribute("src")
        );
        return makeItem(title, url, poster);
    }

    async function searchGoogle(query) {
        const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`${query} site:memojav.org`)}`;
        const response = await http_get(searchUrl, {
            "User-Agent": USER_AGENT,
            "Referer": "https://www.google.com/"
        });
        if (!response || response.status !== 200) {
            throw new Error("Google search returned HTTP " + (response?.status || "?"));
        }

        const doc = await parseHtml(response.body);
        const results = [];
        const seen = new Set();
        doc.querySelectorAll("a[href]").forEach(link => {
            let href = link.getAttribute("href") || "";
            const wrapped = href.match(/[?&](?:q|url)=([^&]+)/);
            if (wrapped) {
                try {
                    href = decodeURIComponent(wrapped[1].replace(/\+/g, "%20"));
                } catch (_) {
                    return;
                }
            }

            const url = getSiteVideoUrl(href);
            const title = link.querySelector("h3")?.textContent?.trim()
                || link.textContent?.trim();
            if (!url || !title || seen.has(url)) return;
            seen.add(url);
            results.push({ url, title });
        });

        const items = await Promise.all(results.slice(0, 10).map(result =>
            makeSearchItemFromPage(result.url, result.title)
        ));
        return items.filter(Boolean);
    }

    function normalizeSearchText(text) {
        return String(text || "").toLowerCase().replace(/[\s-]+/g, " ").trim();
    }

    async function searchRecentVideos(query) {
        const paths = ["/video/", "/best/"];
        const urls = paths.flatMap(path =>
            Array.from({ length: SEARCH_PAGES }, (_, index) => makePageUrl(path, index + 1))
        );
        const responses = await Promise.allSettled(urls.map(async url => {
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                throw new Error("Unable to load recent videos");
            }
            return await parseHtml(response.body);
        }));
        const docs = responses.filter(result => result.status === "fulfilled").map(result => result.value);
        if (!docs.length) throw new Error("MemoJav recent video pages could not be searched");

        const needle = normalizeSearchText(query);
        const items = new Map();
        docs.forEach(doc => {
            doc.querySelectorAll("a.video-item").forEach(card => {
                const searchable = normalizeSearchText(card.textContent);
                if (!searchable.includes(needle)) return;
                const item = parseItem(card);
                if (item && !items.has(item.url)) items.set(item.url, item);
            });
        });
        return Array.from(items.values()).slice(0, 40);
    }

    async function search(query, cb) {
        try {
            const cleanQuery = String(query || "").trim();
            if (!cleanQuery) return cb({ success: true, data: [] });

            let directError;
            const codeMatch = cleanQuery.match(/^([a-z]+)[\s-]*(\d+[a-z]?)$/i);
            if (codeMatch) {
                const code = `${codeMatch[1]}-${codeMatch[2]}`.toUpperCase();
                try {
                    const directItem = await makeSearchItemFromPage(`${BASE_URL}/video/${code}`, code);
                    if (directItem) return cb({ success: true, data: [directItem] });
                } catch (e) {
                    directError = String(e?.message || e);
                }
            }

            let sitemapError;
            try {
                const sitemapItems = await searchVideoSitemap(cleanQuery);
                if (sitemapItems.length) return cb({ success: true, data: sitemapItems });
            } catch (e) {
                sitemapError = String(e?.message || e);
            }

            let googleError;
            try {
                const googleItems = await searchGoogle(cleanQuery);
                if (googleItems.length) return cb({ success: true, data: googleItems });
            } catch (e) {
                googleError = String(e?.message || e);
            }

            let recentItems = [];
            let recentError;
            try {
                recentItems = await searchRecentVideos(cleanQuery);
            } catch (e) {
                recentError = String(e?.message || e);
            }
            if (recentItems.length || (!sitemapError && !googleError && !recentError)) {
                return cb({ success: true, data: recentItems });
            }
            const errors = [directError, sitemapError, googleError, recentError].filter(Boolean);
            throw new Error(`MemoJav search failed: ${errors.join("; ")}`);
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: String(e?.message || e) });
        }
    }

    async function load(url, cb) {
        try {
            const response = await http_get(url, HEADERS);
            if (!response || response.status !== 200) {
                return cb({ success: false, errorCode: "SITE_OFFLINE" });
            }

            const doc = await parseHtml(response.body);
            const title = doc.querySelector("h1")?.textContent?.trim()
                || getMeta(doc, "meta[property='og:title']");
            const poster = fixUrl(getMeta(doc, "meta[property='og:image']"));
            const description = getMeta(doc, "meta[name='description']");
            if (!title || !poster) {
                return cb({ success: false, errorCode: "PARSE_ERROR", message: "Missing title or poster" });
            }

            const recommendations = parseItems(doc).filter(item => item.url !== url).slice(0, 20);
            const item = makeItem(title, url, poster, {
                description,
                recommendations: recommendations.length ? recommendations : undefined,
                episodes: [
                    new Episode({
                        name: "Full Video",
                        url,
                        season: 1,
                        episode: 1
                    })
                ]
            });
            cb({ success: true, data: item });
        } catch (e) {
            cb({ success: false, errorCode: "PARSE_ERROR", message: e.message });
        }
    }

    async function loadStreams(url, cb) {
        try {
            const videoId = url.match(/\/video\/([a-z0-9-]+)/i)?.[1];
            if (!videoId) {
                return cb({ success: false, errorCode: "INVALID_URL", message: "MemoJav video ID not found" });
            }

            const embedUrl = `${BASE_URL}/embed/${videoId}`;
            const timestamp = String(Date.now());
            const encodedTimestamp = btoa(timestamp);
            const signature = encodedTimestamp.substring(
                Math.max(0, encodedTimestamp.length - 12),
                Math.max(0, encodedTimestamp.length - 2)
            );
            let checksum = 1;
            for (let i = 0; i < 10; i++) {
                checksum += signature.charCodeAt(i) * i * 1743;
            }

            const endpoint = `${BASE_URL}/hls/get_video_info.php?id=${encodeURIComponent(videoId)}`
                + `&sig=${encodeURIComponent(signature)}&sts=${checksum}`;
            const response = await http_get(endpoint, {
                ...HEADERS,
                "Referer": embedUrl,
                "X-Requested-With": "XMLHttpRequest"
            });
            if (!response || response.status !== 200) {
                throw new Error("Unable to resolve MemoJav stream");
            }

            const payload = JSON.parse(response.body.replace(/^\s*for\s*\(\s*;;\s*\)\s*;\s*/, ""));
            if (!payload.success || !payload.url) {
                throw new Error(payload.reason || "No playable MemoJav stream");
            }

            const streamUrl = decodeURIComponent(payload.url);
            const headers = { "Referer": embedUrl };
            if (payload.type === "hls") {
                return cb({
                    success: true,
                    data: [new StreamResult({
                        url: streamUrl,
                        source: "MemoJav",
                        quality: "Auto",
                        headers
                    })]
                });
            }

            if (payload.type === "mp4") {
                const sources = [
                    { suffix: "=m37", quality: "1080p" },
                    { suffix: "=m22", quality: "720p" },
                    { suffix: "=m18", quality: "360p" }
                ].map(source => new StreamResult({
                    url: streamUrl + source.suffix,
                    source: "MemoJav",
                    quality: source.quality,
                    headers
                }));
                return cb({ success: true, data: sources });
            }

            throw new Error(payload.type === "encoding"
                ? "MemoJav is still processing this video"
                : "MemoJav did not return a playable stream");
        } catch (e) {
            cb({ success: false, errorCode: "STREAM_ERROR", message: e.message });
        }
    }

    globalThis.getHome = getHome;
    globalThis.search = search;
    globalThis.load = load;
    globalThis.loadStreams = loadStreams;
})();
