(function() {
    const BASE_URL = manifest.baseUrl;
    const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:137.0) Gecko/20100101 Firefox/137.0";
    const HEADERS = {
        "User-Agent": USER_AGENT,
        "Referer": BASE_URL + "/"
    };

    const CATEGORIES = [
        { name: "New Videos", path: "/video/" },
        { name: "Best Videos", path: "/best/" }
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

    function parseItems(doc) {
        return Array.from(doc.querySelectorAll("a.video-item")).map(card => {
            const link = fixUrl(card.getAttribute("href") || "");
            const title = card.querySelector(".video-title")?.textContent?.trim()
                || card.getAttribute("aria-label")?.trim();
            const poster = fixUrl(card.querySelector("img.video-poster")?.getAttribute("src") || "");
            return makeItem(title, link, poster);
        }).filter(Boolean);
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
                return [category.name, parseItems(await parseHtml(response.body))];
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

    async function search(query, cb) {
        try {
            const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(`site:memojav.org ${query}`)}`;
            const response = await http_get(searchUrl, {
                "User-Agent": USER_AGENT,
                "Referer": "https://www.google.com/"
            });
            if (!response || response.status !== 200) {
                throw new Error("Unable to search MemoJav");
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
                    } catch (e) {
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

            const items = await Promise.all(results.slice(0, 10).map(async result => {
                const page = await http_get(result.url, HEADERS);
                if (!page || page.status !== 200) return null;
                const detail = await parseHtml(page.body);
                const title = detail.querySelector("h1")?.textContent?.trim() || result.title;
                const poster = fixUrl(getMeta(detail, "meta[property='og:image']"));
                return makeItem(title, result.url, poster);
            }));
            cb({ success: true, data: items.filter(Boolean) });
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: e.message });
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

            const item = makeItem(title, url, poster, {
                description,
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
