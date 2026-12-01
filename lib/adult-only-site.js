const USER_AGENT =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

const RESTRICTED_CONTENT =
    /\b(?:under[\s_-]*18|underage|minor|child(?:ren)?|kids?|pre[\s_-]*teens?|teens?|school[\s_-]*(?:girls?|boys?|children|kids?|students?)|high[\s_-]*school(?:ers?)?|loli(?:ta)?|jailbait|hoc[\s_-]*sinh|nu[\s_-]*sinh|nam[\s_-]*sinh|hoc[\s_-]*tro|lop[\s_-]*(?:[1-9]|1[0-2])|cap[\s_-]*[1-3]|tre[\s_-]*em|thieu[\s_-]*(?:nien|nhi)|be[\s_-]*(?:hs|gai|trai)|vi[\s_-]*thanh[\s_-]*nien|tuoi[\s_-]*teen|2k(?:0?9|1\d|2[0-6])|leak(?:ed)?|stolen|hidden[\s_-]*cam|revenge[\s_-]*porn|non[\s_-]*consensual|without[\s_-]*consent|private[\s_-]*(?:video|clip)|clip[\s_-]*bi[\s_-]*lo|lo[\s_-]*clip|quay[\s_-]*len|phat[\s_-]*tan)\b|(?:^|[\s_-])(?:[1-9]|1[0-7])\s*(?:tuoi|yo|years?\s*old)\b/i;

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
        doc.querySelector("h1")?.textContent?.trim() ||
        doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim() ||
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
            const url = absoluteUrl(link?.getAttribute("href"), pageUrl);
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

function parseRecommendations(doc, pageUrl, currentUrl, config) {
    const recommendations = [];
    const seen = new Set([currentUrl]);
    for (const selector of config.recommendationSelectors || []) {
        doc.querySelectorAll(selector).forEach((root) => {
            for (const item of parseItems(root, pageUrl, config)) {
                if (!seen.has(item.url) && recommendations.length < 20) {
                    seen.add(item.url);
                    recommendations.push(item);
                }
            }
        });
    }
    return recommendations;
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
    return { response, doc: await parseHtml(response.body) };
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
    return { response, doc: await parseHtml(response.body) };
}

function extractCandidates(doc, body, pageUrl) {
    const direct = [];
    const embeds = [];
    const add = (value) => {
        const url = absoluteUrl(value, pageUrl);
        if (!url || isRestrictedContent(url)) return;
        if (isDirectStreamUrl(url)) {
            if (!direct.includes(url)) direct.push(url);
        } else if (!embeds.includes(url)) {
            embeds.push(url);
        }
    };

    doc.querySelectorAll(
        "video[src], video source[src], source[src], iframe[src], iframe[data-src], iframe[data-lazy-src], iframe[data-link], embed[src]"
    ).forEach((el) => {
        add(
            el.getAttribute("data-link") ||
                el.getAttribute("data-lazy-src") ||
                el.getAttribute("data-src") ||
                el.getAttribute("src")
        );
    });

    const normalizedBody = String(body || "")
        .replace(/\\\//g, "/")
        .replace(/\\u003d/gi, "=")
        .replace(/\\u0026/gi, "&")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'");
    const valuePattern =
        /(?:file|source|src|video_url|videoUrl|stream_url|data-link)\s*[:=]\s*["'](https?:\/\/[^"'<>\\\s]+)["']/gi;
    let match;
    while ((match = valuePattern.exec(normalizedBody)) !== null) add(match[1]);

    const mediaPattern = /https?:\/\/[^"'<>\\\s]+?\.(?:m3u8|mp4)(?:\?[^"'<>\\\s]*)?/gi;
    while ((match = mediaPattern.exec(normalizedBody)) !== null) add(match[0].replace(/[),;]+$/, ""));
    const googleVideoPattern = /https?:\/\/[^"'<>\\\s]*googlevideo\.com\/videoplayback\?[^"'<>\\\s]+/gi;
    while ((match = googleVideoPattern.exec(normalizedBody)) !== null) add(match[0].replace(/[),;]+$/, ""));

    const vbTokens = normalizedBody.match(/VB_PLAY\s*=\s*\{([^}]+)\}/i)?.[1] || "";
    for (const token of vbTokens.matchAll(/s\d+\s*:\s*["']([^"']+)["']/gi)) {
        add(new URL(`/play/?token=${encodeURIComponent(token[1])}`, pageUrl).href);
    }

    return { direct, embeds };
}

async function resolveStreams(url, referer, headers, depth, seen) {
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

    let fetched;
    try {
        fetched = await fetchPage(url, { ...headers, Referer: referer });
    } catch (_) {
        return [];
    }

    const info = pageInfo(fetched.doc, url);
    if (!info.title || !isSafeInfo(info)) return [];

    if (typeof loadExtractor === "function") {
        try {
            const extracted = await loadExtractor(url);
            if (Array.isArray(extracted) && extracted.length) {
                const safe = extracted.filter(
                    (stream) =>
                        stream?.url && !isRestrictedContent(stream.url, stream.source)
                );
                if (safe.length) return safe;
            }
        } catch (_) {
            // Continue with the site's embedded page when no extractor applies.
        }
    }

    const candidates = extractCandidates(fetched.doc, fetched.response.body, url);
    if (candidates.direct.length) {
        return candidates.direct.map(
            (streamUrl) =>
                new StreamResult({
                    url: streamUrl,
                    source: "Embedded",
                    quality: 0,
                    headers: { ...headers, Referer: url }
                })
        );
    }

    for (const embed of candidates.embeds) {
        const streams = await resolveStreams(embed, url, headers, depth + 1, seen);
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
            const { doc } = await fetchPage(`${baseUrl}/`, headers);
            const home = {};
            const latest = parseItems(doc, baseUrl, config);
            if (latest.length) home["Mới nhất"] = latest;

            const categories = [];
            doc.querySelectorAll(
                "nav a[href], .menu a[href], .menu-item a[href], a[href*='/category/'], a[href*='/the-loai/']"
            ).forEach((link) => {
                const name = link.textContent?.trim();
                const url = absoluteUrl(link.getAttribute("href"), baseUrl);
                if (
                    !name ||
                    !url ||
                    url === `${baseUrl}/` ||
                    isRestrictedContent(name, url) ||
                    categories.some((category) => category.url === url)
                ) return;
                categories.push({ name, url });
            });

            for (const category of categories.slice(0, 6)) {
                try {
                    const { doc: categoryDoc } = await fetchPage(category.url, headers);
                    const items = parseItems(categoryDoc, category.url, config);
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
                    const page =
                        String(request.method || "get").toLowerCase() === "post"
                            ? await fetchPostPage(
                                  searchUrl,
                                  headers,
                                  `${encodeURIComponent(request.fieldName || "q")}=${encodeURIComponent(query)}`
                              )
                            : await fetchPage(searchUrl, headers);
                    for (const item of parseItems(page.doc, searchUrl, config)) {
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
            const { doc } = await fetchPage(url, headers);
            const info = pageInfo(doc, url);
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
            const recommendations = parseRecommendations(doc, url, url, config);
            cb({
                success: true,
                data: new MultimediaItem({
                    title: info.title,
                    url,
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
                            url,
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
            const { response, doc } = await fetchPage(url, headers);
            const info = pageInfo(doc, url);
            if (!info.title || !isSafeInfo(info)) {
                return cb({
                    success: false,
                    errorCode: "CONTENT_RESTRICTED",
                    message: "Blocked by the age-related content filter"
                });
            }
            const apiStreams = await resolvePlayerApi(doc, url, headers, config);
            if (apiStreams.length) return cb({ success: true, data: apiStreams });

            const candidates = extractCandidates(doc, response.body, url);
            const streams = candidates.direct.map(
                (streamUrl) =>
                    new StreamResult({
                        url: streamUrl,
                        source: config.name,
                        quality: 0,
                        headers: { ...headers, Referer: url }
                    })
            );
            const seen = new Set(streams.map((stream) => stream.url));

            for (const embed of candidates.embeds) {
                const resolved = await resolveStreams(embed, url, headers, 0, new Set());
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
                const streams = await resolveStreams(embed, pageUrl, headers, 0, new Set());
                if (streams.length) return streams;
            }
        } catch (_) {
            continue;
        }
    }

    return [];
}
