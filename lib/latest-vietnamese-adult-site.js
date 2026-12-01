const USER_AGENT =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

const EMBED_PLAYER_SELECTORS = [
    "video",
    ".video-player",
    "#video",
    ".player",
    "#player",
    ".jwplayer",
    ".flowplayer",
    ".video-container",
    "[data-player]"
];

const RESTRICTED_CONTENT =
    /\b(?:under[\s_-]*18|underage|minor|child(?:ren)?|kids?|pre[\s_-]*teens?|teens?|school[\s_-]*(?:girls?|boys?|children|kids?|students?|uniform)|high[\s_-]*school(?:ers?)?|loli(?:ta)?|jailbait|hoc[\s_-]*sinh|nu[\s_-]*sinh|nam[\s_-]*sinh|hoc[\s_-]*tro|lop[\s_-]*(?:[1-9]|1[0-2])|cap[\s_-]*[1-3]|tre[\s_-]*em|thieu[\s_-]*(?:nien|nhi)|be[\s_-]*(?:hs|gai|trai)|vi[\s_-]*thanh[\s_-]*nien|tuoi[\s_-]*teen|2k(?:0?9|1\d|2[0-6])|leak(?:ed)?|stolen|hidden[\s_-]*cam|revenge[\s_-]*porn|non[\s_-]*consensual|without[\s_-]*consent|private[\s_-]*(?:video|clip)|clip[\s_-]*bi[\s_-]*lo|lo[\s_-]*clip|quay[\s_-]*len|phat[\s_-]*tan|rape(?:d)?|sexual[\s_-]*assault|forced|coerc(?:ed|ion)|blackmail|sextortion|hiep[\s_-]*dam|cuong[\s_-]*hiep|khong[\s_-]*dong[\s_-]*thuan|ep[\s_-]*buoc)\b|(?:^|[\s_-])(?:[1-9]|1[0-7])\s*(?:tuoi|yo|years?\s*old)\b/i;

let restrictedContentFilterEnabled = false;

function normalizeText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[ăâ]/g, "a")
        .replace(/ê/g, "e")
        .replace(/[ôơ]/g, "o")
        .replace(/ư/g, "u")
        .replace(/đ/g, "d");
}

function isRestrictedContent(...values) {
    return false
    //if (!restrictedContentFilterEnabled) return false;
    //return RESTRICTED_CONTENT.test(normalizeText(values.filter(Boolean).join(" ")));
}

function absoluteUrl(value, baseUrl) {
    if (!value) return "";
    try {
        return new URL(String(value).replace(/&amp;/g, "&"), baseUrl).href;
    } catch (_) {
        return "";
    }
}

function pageTitle(doc) {
    return (
        doc.querySelector(".video-info-title, .header-title, #page-title, .video-title")?.textContent?.trim() ||
        doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() ||
        doc.querySelector("h1:not(.hidden)")?.textContent?.trim() ||
        doc.querySelector("title")?.textContent?.trim() ||
        ""
    );
}

function pageInfo(doc, url) {
    const title = pageTitle(doc);
    const posterUrl = absoluteUrl(
        doc.querySelector("meta[property='og:image']")?.getAttribute("content") ||
            doc.querySelector("article img, .post img, .video-player img")?.getAttribute("data-src") ||
            doc.querySelector("article img, .post img, .video-player img")?.getAttribute("src"),
        url
    );
    const description =
        doc.querySelector("meta[property='og:description']")?.getAttribute("content")?.trim() ||
        doc.querySelector("meta[name='description']")?.getAttribute("content")?.trim() ||
        "";
    const tags = [];
    doc.querySelectorAll(
        ".post-categories a, .categories a, .video-categories a, .video-tags a, .tags a, a[rel='tag']"
    ).forEach((el) => {
        const tag = el.textContent?.trim();
        if (tag && !tags.includes(tag)) tags.push(tag);
    });

    return { title, posterUrl, description, tags, url };
}

function isSafeInfo(info) {
    return !isRestrictedContent(info.title, info.url, info.description, ...(info.tags || []));
}

function isDirectStreamUrl(url) {
    return /\.(?:m3u8|mp4)(?:[?#]|$)/i.test(url) || /googlevideo\.com\/videoplayback/i.test(url);
}

function isAdvertisementUrl(value) {
    try {
        const parsed = new URL(value);
        const host = parsed.hostname.toLowerCase();
        return (
            /(^|\.)(?:ads?|adserver|doubleclick|magsrv|popads|propellerads|exoclick|trafficjunky)(\.|$)/i.test(host) ||
            /\/(?:ads?|advert(?:isement)?s?|banners?|promos?)(?:\/|[-_.]|$)/i.test(parsed.pathname)
        );
    } catch (_) {
        return true;
    }
}

function canonicalPageUrl(doc, fallback) {
    const canonical =
        doc.querySelector("link[rel='canonical']")?.getAttribute("href") ||
        doc.querySelector("meta[property='og:url']")?.getAttribute("content");
    return absoluteUrl(canonical, fallback) || fallback;
}

function parseItems(doc, pageUrl, config) {
    const items = [];
    const seen = new Set();
    const selectors = config.cardSelectors || [];

    for (const selector of selectors) {
        doc.querySelectorAll(selector).forEach((card) => {
            const anchors = Array.from(card.querySelectorAll("a[href]"));
            const preferred = card.querySelector(
                "h2 a, h3 a, h4 a, .entry-title a, .video-title a, .title a, a[title]"
            );
            const link =
                preferred && anchors.includes(preferred)
                    ? preferred
                    : anchors.find((anchor) => !isNavigationLink(anchor.getAttribute("href") || ""));
            let url = absoluteUrl(link?.getAttribute("href"), pageUrl);
            if (url && config.unwrapQueryParam) {
                try {
                    const target = new URL(url).searchParams.get(config.unwrapQueryParam);
                    if (target && /^https?:\/\//i.test(target)) url = absoluteUrl(target, url);
                } catch (_) {
                    url = "";
                }
            }
            if (!url || seen.has(url) || isNavigationLink(url)) return;

            const image = card.querySelector("img");
            const title =
                link?.getAttribute("title")?.trim() ||
                link?.textContent?.trim() ||
                image?.getAttribute("alt")?.trim() ||
                "";
            if (
                !title ||
                isRestrictedContent(title, url, image?.getAttribute("alt"), card.textContent)
            ) return;

            const posterUrl = absoluteUrl(
                image?.getAttribute("data-src") ||
                    image?.getAttribute("data-lazy-src") ||
                    image?.getAttribute("data-original") ||
                    image?.getAttribute("src"),
                pageUrl
            );
            seen.add(url);
            items.push(
                new MultimediaItem({
                    title,
                    url,
                    posterUrl,
                    type: "movie",
                    isAdult: true,
                    contentRating: "18+"
                })
            );
        });
    }

    return items;
}

function isNavigationLink(value) {
    try {
        const path = new URL(value, "https://example.invalid").pathname.toLowerCase();
        return /\/(?:category|tag|search|page|author|login|register|upload|contact|about)(?:\/|$)/i.test(path);
    } catch (_) {
        return true;
    }
}

async function fetchPage(url, headers) {
    const response = await http_get(url, headers);
    if (!response || !response.body || response.status < 200 || response.status >= 400) {
        throw new Error(`Request failed (${response?.status || "no response"})`);
    }
    const doc = await parseHtml(response.body);
    return { response, doc, url: canonicalPageUrl(doc, url) };
}

async function fetchPostPage(url, headers, body) {
    if (typeof http_post !== "function") {
        throw new Error("POST helper is unavailable");
    }
    const response = await http_post(
        url,
        { ...headers, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body
    );
    if (!response || !response.body || response.status < 200 || response.status >= 400) {
        throw new Error(`Request failed (${response?.status || "no response"})`);
    }
    const doc = await parseHtml(response.body);
    return { response, doc, url: canonicalPageUrl(doc, url) };
}

async function loadRecommendations(doc, pageUrl, currentUrl, config, headers) {
    const recommendations = [];
    const seen = new Set([currentUrl]);
    const addItems = (items) => {
        for (const item of items) {
            if (!seen.has(item.url) && recommendations.length < 20) {
                seen.add(item.url);
                recommendations.push(item);
            }
        }
    };

    for (const selector of config.recommendationSelectors || []) {
        doc.querySelectorAll(selector).forEach((root) => {
            addItems(parseItems(root, pageUrl, config));
        });
    }
    if (recommendations.length || !config.recommendationFallbackSelectors?.length) {
        return recommendations;
    }

    let checked = 0;
    const pageOrigin = new URL(pageUrl).origin;
    for (const selector of config.recommendationFallbackSelectors) {
        for (const link of doc.querySelectorAll(selector)) {
            if (checked >= 3 || recommendations.length >= 20) return recommendations;
            const target = absoluteUrl(link.getAttribute("href"), pageUrl);
            if (!target || seen.has(target) || new URL(target).origin !== pageOrigin) continue;
            checked += 1;
            try {
                const page = await fetchPage(target, headers);
                addItems(parseItems(page.doc, page.url, config));
            } catch (_) {
                continue;
            }
        }
    }
    return recommendations;
}

function extractCandidates(doc, body, pageUrl, config, includeScripts = true) {
    const direct = [];
    const embeds = [];
    const add = (value) => {
        const url = absoluteUrl(value, pageUrl);
        if (!url || isAdvertisementUrl(url) || isRestrictedContent(url)) return;
        if (isDirectStreamUrl(url)) {
            if (!direct.includes(url)) direct.push(url);
        } else if (!embeds.includes(url)) {
            embeds.push(url);
        }
    };

    const hasAdAncestor = (element) => {
        let current = element;
        while (current) {
            const marker = `${current.getAttribute?.("id") || ""} ${current.getAttribute?.("class") || ""}`;
            if (/\b(?:ads?|advert|banner|sponsor|promo|popunder)\b/i.test(marker)) return true;
            current = current.parentElement;
        }
        return false;
    };
    const mediaSelector =
        "video[src], video source[src], source[src], iframe[src], iframe[data-src], iframe[data-lazy-src], iframe[data-link], embed[src], [data-link], [data-video-url], [data-file]" +
        (config.includePlayerDataSrc ? ", [data-src], [data-lazy-src]" : "");
    const configuredRoots = config.playerSelectors?.length
        ? Array.from(doc.querySelectorAll(config.playerSelectors.join(", ")))
        : Array.from(
              doc.querySelectorAll(EMBED_PLAYER_SELECTORS.join(", "))
          );
    const visited = new Set();
    const readElement = (element) => {
        if (!element || visited.has(element) || hasAdAncestor(element)) return;
        visited.add(element);
        const tag = String(element.tagName || "").toLowerCase();
        if (
            ["video", "source", "iframe", "embed"].includes(tag) ||
            element.getAttribute?.("data-link") ||
            element.getAttribute?.("data-video-url") ||
            element.getAttribute?.("data-file") ||
            (config.includePlayerDataSrc &&
                (element.getAttribute?.("data-src") || element.getAttribute?.("data-lazy-src")))
        ) {
            add(
                element.getAttribute("data-link") ||
                    element.getAttribute("data-video-url") ||
                    element.getAttribute("data-file") ||
                    (config.includePlayerDataSrc && element.getAttribute("data-lazy-src")) ||
                    (config.includePlayerDataSrc && element.getAttribute("data-src")) ||
                    element.getAttribute("data-lazy-src") ||
                    element.getAttribute("data-src") ||
                    element.getAttribute("src")
            );
        }
        element.querySelectorAll?.(mediaSelector).forEach(readElement);
    };
    configuredRoots.forEach(readElement);

    if (config.videoObjectMicrodata) {
        doc.querySelectorAll("[itemprop]").forEach((element) => {
            const itemprop = String(element.getAttribute("itemprop") || "").toLowerCase();
            if (itemprop !== "contenturl" && itemprop !== "embedurl") return;
            let current = element;
            let isVideoObject = false;
            while (current) {
                if (/VideoObject/i.test(current.getAttribute?.("itemtype") || "")) {
                    isVideoObject = true;
                    break;
                }
                current = current.parentElement;
            }
            if (!isVideoObject) return;
            add(
                element.getAttribute("content") ||
                    element.getAttribute("href") ||
                    element.getAttribute("src") ||
                    element.getAttribute("data-src")
            );
        });
    }

    const visitJsonLd = (value) => {
        if (Array.isArray(value)) {
            value.forEach(visitJsonLd);
            return;
        }
        if (!value || typeof value !== "object") return;
        const type = Array.isArray(value["@type"]) ? value["@type"].join(" ") : value["@type"];
        if (/\bVideoObject\b/i.test(String(type || ""))) {
            add(value.contentUrl);
            if (!value.contentUrl) add(value.embedUrl);
        }
        Object.values(value).forEach(visitJsonLd);
    };

    const scripts = Array.from(doc.querySelectorAll("script")).filter(
        (script) =>
            includeScripts || /application\/ld\+json/i.test(script.getAttribute("type") || "")
    );
    for (const script of scripts) {
        const text = script.textContent || "";
        if (/application\/ld\+json/i.test(script.getAttribute("type") || "")) {
            try {
                visitJsonLd(JSON.parse(text));
            } catch (_) {
                continue;
            }
            continue;
        }
        if (!includeScripts) continue;
        const normalized = text
            .replace(/\\\//g, "/")
            .replace(/\\u003d/gi, "=")
            .replace(/\\u0026/gi, "&")
            .replace(/&amp;/gi, "&")
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/gi, "'");
        const embedConfigPattern =
            /\b(?:hls_url|hls_fallback_url|storage_url|cdn_streaming_url|cdn_secondary_streaming_url)\s*:\s*["'](https?:\/\/[^"'<>\\\s]+)["']/gi;
        let match;
        while ((match = embedConfigPattern.exec(normalized)) !== null) add(match[1]);

        if (
            !/\b(?:jwplayer|videojs)\b/i.test(text) ||
            /\b(?:adserver|advertisement|popunder|banner-ad)\b/i.test(text)
        ) {
            continue;
        }
        const valuePattern =
            /(?:file|source|src|video_url|videoUrl|stream_url|contentUrl|data-link)\s*[:=]\s*["'](https?:\/\/[^"'<>\\\s]+)["']/gi;
        while ((match = valuePattern.exec(normalized)) !== null) add(match[1]);
        const mediaPattern = /https?:\/\/[^"'<>\\\s]+?\.(?:m3u8|mp4)(?:\?[^"'<>\\\s]*)?/gi;
        while ((match = mediaPattern.exec(normalized)) !== null) {
            add(match[0].replace(/[),;]+$/, ""));
        }
    }

    const normalizedBody = String(body || "")
        .replace(/\\\//g, "/")
        .replace(/\\u003d/gi, "=")
        .replace(/\\u0026/gi, "&")
        .replace(/&amp;/gi, "&");
    const vbTokens = normalizedBody.match(/VB_PLAY\s*=\s*\{([^}]+)\}/i)?.[1] || "";
    if (configuredRoots.length) {
        for (const token of vbTokens.matchAll(/s\d+\s*:\s*["']([^"']+)["']/gi)) {
            add(new URL(`/play/?token=${encodeURIComponent(token[1])}`, pageUrl).href);
        }
    }

    return { direct, embeds };
}

async function extractWithRegistry(url, referer, headers) {
    if (typeof loadExtractor !== "function") return [];
    try {
        const extracted = await loadExtractor(url);
        if (!Array.isArray(extracted)) return [];
        return extracted.filter(
            (stream) =>
                stream?.url &&
                !isAdvertisementUrl(stream.url) &&
                !isRestrictedContent(stream.url, stream.source)
        ).map(
            (stream) =>
                new StreamResult({
                    url: stream.url,
                    source: stream.source,
                    quality: stream.quality,
                    headers: { ...headers, ...(stream.headers || {}), Referer: referer },
                    subtitles: stream.subtitles,
                    drmKid: stream.drmKid,
                    licenseUrl: stream.licenseUrl
                })
        );
    } catch (_) {
        return [];
    }
}

async function resolveStreams(url, referer, headers, depth, seen, config) {
    if (!url || depth > 3 || seen.has(url) || isRestrictedContent(url)) return [];
    seen.add(url);

    if (isDirectStreamUrl(url)) {
        return [
            new StreamResult({
                url,
                source: "Direct",
                quality: 0,
                headers: { ...headers, Referer: referer }
            })
        ];
    }

    const extracted = await extractWithRegistry(url, referer, headers);
    if (extracted.length) return extracted;

    let fetched;
    try {
        fetched = await fetchPage(url, { ...headers, Referer: referer });
    } catch (_) {
        return [];
    }

    const pageUrl = fetched.url;
    const info = pageInfo(fetched.doc, pageUrl);
    if (info.title && !isSafeInfo(info)) return [];

    const candidates = extractCandidates(
        fetched.doc,
        fetched.response.body,
        pageUrl,
        {
            ...config,
            playerSelectors: config.embedPlayerSelectors || EMBED_PLAYER_SELECTORS
        },
        config.skipEmbedScripts !== true
    );
    if (candidates.direct.length) {
        return candidates.direct.map(
            (streamUrl) =>
                new StreamResult({
                    url: streamUrl,
                    source: "Embedded",
                    quality: 0,
                    headers: { ...headers, Referer: pageUrl }
                })
        );
    }

    for (const embed of candidates.embeds) {
        const streams = await resolveStreams(embed, pageUrl, headers, depth + 1, seen, config);
        if (streams.length) return streams;
    }
    return [];
}

function installAdultOnlySite(config) {
    restrictedContentFilterEnabled = config.filterRestrictedContent === true;
    const baseUrl = (manifest.baseUrl || config.baseUrl).replace(/\/+$/, "");
    const headers = {
        "User-Agent": USER_AGENT,
        Referer: `${baseUrl}/`
    };

    async function getHome(cb) {
        try {
            const homeUrl = config.homePath ? new URL(config.homePath, `${baseUrl}/`).href : `${baseUrl}/`;
            const homePage = await fetchPage(homeUrl, headers);
            const { doc } = homePage;
            const home = {};
            const latest = parseItems(doc, homePage.url, config);
            if (latest.length) home["Mới nhất"] = latest;

            const categories = [];
            doc.querySelectorAll(
                "nav a[href], .menu a[href], .menu-item a[href], a[href*='/category/'], a[href*='/the-loai/']"
            ).forEach((link) => {
                const name = link.textContent?.trim();
                const url = absoluteUrl(link.getAttribute("href"), homePage.url);
                if (
                    !name ||
                    !url ||
                    url === `${homePage.url.replace(/\/+$/, "")}/` ||
                    isRestrictedContent(name, url) ||
                    categories.some((category) => category.url === url)
                ) return;
                categories.push({ name, url });
            });

            for (const category of categories.slice(0, 6)) {
                try {
                    const categoryPage = await fetchPage(category.url, headers);
                    const items = parseItems(categoryPage.doc, categoryPage.url, config);
                    if (items.length) home[category.name] = items;
                } catch (_) {
                    continue;
                }
            }

            cb({ success: true, data: home });
        } catch (error) {
            cb({ success: false, errorCode: "HOME_ERROR", message: error.message });
        }
    }

    async function search(query, cb) {
        try {
            if (isRestrictedContent(query)) return cb({ success: true, data: [] });
            const requests = [
                ...(config.searchRequests || []),
                ...(config.searchPaths || [
                    "/?s={query}",
                    "/search?q={query}",
                    "/search?keyword={query}"
                ]).map((path) => ({ method: "get", path }))
            ];
            const results = [];
            const seen = new Set();

            for (const request of requests) {
                const path = request.path.replace("{query}", encodeURIComponent(query));
                const searchUrl = new URL(path, `${baseUrl}/`).href;
                try {
                    let page;
                    if (String(request.method || "get").toLowerCase() === "post") {
                        const fields = request.fields || [request.fieldName || "q"];
                        const body = fields
                            .map((field) => `${encodeURIComponent(field)}=${encodeURIComponent(query)}`)
                            .join("&");
                        page = await fetchPostPage(searchUrl, headers, body);
                    } else {
                        page = await fetchPage(searchUrl, headers);
                    }
                    for (const item of parseItems(page.doc, page.url, config)) {
                        if (!seen.has(item.url)) {
                            seen.add(item.url);
                            results.push(item);
                        }
                    }
                    if (results.length) break;
                } catch (_) {
                    continue;
                }
            }

            cb({ success: true, data: results });
        } catch (error) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: error.message });
        }
    }

    async function load(url, cb) {
        try {
            const page = await fetchPage(url, headers);
            const info = pageInfo(page.doc, page.url);
            if (!isSafeInfo(info)) {
                return cb({
                    success: false,
                    errorCode: "CONTENT_RESTRICTED",
                    message: "Blocked by the age-related content filter"
                });
            }
            if (!info.title) {
                return cb({ success: false, errorCode: "PARSE_ERROR", message: "Missing title" });
            }
            const recommendations = await loadRecommendations(
                page.doc,
                page.url,
                page.url,
                config,
                headers
            );
            cb({
                success: true,
                data: new MultimediaItem({
                    title: info.title,
                    url: page.url,
                    posterUrl: info.posterUrl,
                    description: info.description,
                    tags: info.tags.length ? info.tags : undefined,
                    type: "movie",
                    isAdult: true,
                    contentRating: "18+",
                    ...(recommendations.length ? { recommendations } : {}),
                    episodes: [
                        new Episode({
                            name: "Play",
                            url: page.url,
                            season: 1,
                            episode: 1,
                            posterUrl: info.posterUrl || undefined
                        })
                    ]
                })
            });
        } catch (error) {
            cb({ success: false, errorCode: "LOAD_ERROR", message: error.message });
        }
    }

    async function loadStreams(url, cb) {
        try {
            const page = await fetchPage(url, headers);
            const { response, doc } = page;
            const pageUrl = page.url;
            const info = pageInfo(doc, pageUrl);
            if (!info.title) {
                return cb({ success: false, errorCode: "PARSE_ERROR", message: "Missing title" });
            }
            if (!isSafeInfo(info)) {
                return cb({
                    success: false,
                    errorCode: "CONTENT_RESTRICTED",
                    message: "Blocked by the age-related content filter"
                });
            }
            const apiStreams = await resolvePlayerApi(doc, pageUrl, headers, config);
            if (apiStreams.length) return cb({ success: true, data: apiStreams });

            const candidates = extractCandidates(
                doc,
                response.body,
                pageUrl,
                config,
                config.skipPlayerScripts !== true
            );
            const streams = candidates.direct.map(
                (streamUrl) =>
                    new StreamResult({
                        url: streamUrl,
                        source: config.name,
                        quality: 0,
                        headers: { ...headers, Referer: pageUrl }
                    })
            );
            const seen = new Set(streams.map((stream) => stream.url));

            for (const embed of candidates.embeds) {
                const resolved = await resolveStreams(embed, pageUrl, headers, 0, new Set(), config);
                for (const stream of resolved) {
                    if (
                        !seen.has(stream.url) &&
                        !isRestrictedContent(stream.url, stream.source)
                    ) {
                        seen.add(stream.url);
                        stream.source = config.name;
                        streams.push(stream);
                    }
                }
            }

            if (!streams.length) {
                const extracted = await extractWithRegistry(pageUrl, pageUrl, headers);
                if (extracted.length) return cb({ success: true, data: extracted });
            }

            cb({ success: true, data: streams });
        } catch (error) {
            cb({ success: false, errorCode: "STREAM_ERROR", message: error.message });
        }
    }

    globalThis.getHome = getHome;
    globalThis.search = search;
    globalThis.load = load;
    globalThis.loadStreams = loadStreams;
}

module.exports = { installAdultOnlySite };

async function resolvePlayerApi(doc, pageUrl, headers, config) {
    if (!config.playerApi || typeof http_post !== "function") return [];
    const settings = config.playerApi;
    const videoId = doc
        .querySelector(settings.idSelector)
        ?.getAttribute(settings.idAttribute || "data-video-id");
    if (!videoId || isRestrictedContent(videoId, pageUrl)) return [];

    const servers = Array.from(doc.querySelectorAll(settings.serverSelector || ""))
        .map((el) => el.getAttribute(settings.serverAttribute || "data-server-id"))
        .filter((serverId) => serverId && !isRestrictedContent(serverId));
    if (!servers.length) servers.push(settings.defaultServer || "1");

    for (const serverId of servers) {
        try {
            const endpoint = new URL(settings.path, pageUrl).href;
            const postHeaders = {
                ...headers,
                Referer: pageUrl,
                Origin: new URL(pageUrl).origin,
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                "X-Requested-With": "XMLHttpRequest"
            };
            const body = `id=${encodeURIComponent(videoId)}&server=${encodeURIComponent(serverId)}`;
            const response = await http_post(endpoint, postHeaders, body);
            const payload = JSON.parse(response?.body || "{}");
            const data = payload?.data || {};

            if (data.type === "jwplayer" && Array.isArray(data.sources)) {
                const streams = data.sources
                    .map((source) => {
                        const streamUrl = absoluteUrl(source?.file || source?.src, pageUrl);
                        if (
                            !streamUrl ||
                            isAdvertisementUrl(streamUrl) ||
                            !isDirectStreamUrl(streamUrl) ||
                            isRestrictedContent(streamUrl, source.label)
                        ) {
                            return null;
                        }
                        return new StreamResult({
                            url: streamUrl,
                            source: source.label || `Server ${serverId}`,
                            quality: source.label || 0,
                            headers: { ...headers, Referer: pageUrl }
                        });
                    })
                    .filter(Boolean);
                if (streams.length) return streams;
            }

            if (data.type === "iframe" && data.source) {
                const sourceUrl =
                    String(data.source).match(/<iframe[^>]+src=["']([^"']+)/i)?.[1] || data.source;
                const embed = absoluteUrl(sourceUrl, pageUrl);
                const streams = await resolveStreams(embed, pageUrl, headers, 0, new Set(), config);
                if (streams.length) return streams;
            }
        } catch (_) {
            continue;
        }
    }

    return [];
}
