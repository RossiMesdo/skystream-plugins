(function () {
    const BASE_URL = manifest.baseUrl;
    const PLAYER_BASE_URL = "https://audinifer.com";
    const HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0 Safari/537.36",
        "Referer": `${BASE_URL}/`
    };

    function fixUrl(value, baseUrl = BASE_URL) {
        if (!value) return "";
        try {
            return new URL(value, baseUrl).href;
        } catch (_) {
            return "";
        }
    }

    function parseItems(container) {
        const items = [];
        const seen = new Set();
        container.querySelectorAll("article.loop-video.thumb-block").forEach(article => {
            const link = article.querySelector("a[href]");
            const url = fixUrl(link?.getAttribute("href"));
            const title = (
                link?.getAttribute("title")
                || article.querySelector(".entry-header")?.textContent
                || article.querySelector("img")?.getAttribute("alt")
                || ""
            ).trim();
            if (!url || !title || seen.has(url)) return;
            seen.add(url);

            const image = article.querySelector("img");
            const posterUrl = fixUrl(image?.getAttribute("data-src") || image?.getAttribute("src"));
            items.push(new MultimediaItem({
                title,
                url,
                posterUrl,
                type: "movie",
                isAdult: true,
                contentRating: "18+"
            }));
        });
        return items;
    }

    function skipWhitespace(value, index) {
        while (index < value.length && /\s/.test(value[index])) index++;
        return index;
    }

    function readQuotedString(value, index) {
        const quote = value[index];
        if (quote !== "'" && quote !== '"') return null;

        let result = "";
        for (let i = index + 1; i < value.length; i++) {
            const char = value[i];
            if (char === quote) return { value: result, next: i + 1 };
            if (char !== "\\") {
                result += char;
                continue;
            }

            const escaped = value[++i];
            if (escaped === undefined) return null;
            if (escaped === "n") result += "\n";
            else if (escaped === "r") result += "\r";
            else if (escaped === "t") result += "\t";
            else if (escaped === "b") result += "\b";
            else if (escaped === "f") result += "\f";
            else if (escaped === "v") result += "\v";
            else if (escaped === "x" || escaped === "u") {
                const length = escaped === "x" ? 2 : 4;
                const code = value.slice(i + 1, i + 1 + length);
                if (!new RegExp(`^[0-9a-fA-F]{${length}}$`).test(code)) return null;
                result += String.fromCharCode(parseInt(code, 16));
                i += length;
            } else if (escaped === "\n") {
                continue;
            } else if (escaped === "\r" && value[i + 1] === "\n") {
                i++;
            } else {
                result += escaped;
            }
        }
        return null;
    }

    function readNumber(value, index) {
        const match = /^\d+/.exec(value.slice(index));
        if (!match) return null;
        return { value: Number(match[0]), next: index + match[0].length };
    }

    function unpackPlayerConfig(html) {
        const marker = "eval(function(p,a,c,k,e,d)";
        const markerIndex = html.indexOf(marker);
        if (markerIndex < 0) return "";

        const callIndex = html.indexOf("}(", markerIndex);
        if (callIndex < 0) return "";
        let index = skipWhitespace(html, callIndex + 2);

        const payload = readQuotedString(html, index);
        if (!payload) return "";
        index = skipWhitespace(html, payload.next);
        if (html[index++] !== ",") return "";

        index = skipWhitespace(html, index);
        const radix = readNumber(html, index);
        if (!radix) return "";
        index = skipWhitespace(html, radix.next);
        if (html[index++] !== ",") return "";

        index = skipWhitespace(html, index);
        const count = readNumber(html, index);
        if (!count) return "";
        index = skipWhitespace(html, count.next);
        if (html[index++] !== ",") return "";

        index = skipWhitespace(html, index);
        const words = readQuotedString(html, index);
        if (!words || radix.value < 2 || radix.value > 36) return "";

        const dictionary = words.value.split("|");
        let unpacked = payload.value;
        for (let i = count.value - 1; i >= 0; i--) {
            if (!dictionary[i]) continue;
            const token = i.toString(radix.value);
            unpacked = unpacked.replace(new RegExp(`\\b${token}\\b`, "g"), () => dictionary[i]);
        }
        return unpacked;
    }

    function extractStreamUrls(unpacked, playerUrl) {
        const linksBlock = unpacked.match(/\b(?:var|let|const)\s+links\s*=\s*(\{[^{}]*\})/);
        if (!linksBlock) return [];

        const links = {};
        const linkPattern = /["'](hls\d+)["']\s*:\s*["']([^"']+)["']/g;
        let match;
        while ((match = linkPattern.exec(linksBlock[1]))) links[match[1]] = match[2];

        const sourceExpression = unpacked.match(/sources\s*:\s*\[\s*\{\s*file\s*:\s*([^,}\]]+)/);
        const configured = sourceExpression
            ? Array.from(sourceExpression[1].matchAll(/links\.(hls\d+)/g), entry => entry[1])
            : ["hls4", "hls3", "hls2"];
        const preferred = ["hls3", "hls2", "hls4", ...configured];
        const seen = new Set();
        return preferred
            .filter(key => {
                if (!links[key] || seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .map(key => ({ key, url: fixUrl(links[key], playerUrl) }))
            .filter(link => link.url);
    }

    async function getHome(cb) {
        try {
            const res = await http_get(BASE_URL, HEADERS);
            if (!res?.body) return cb({ success: false, errorCode: "SITE_OFFLINE" });

            const doc = await parseHtml(res.body);
            const data = {};
            doc.querySelectorAll(".widget_videos_block").forEach(section => {
                const name = section.querySelector(".widget-title")?.textContent?.trim() || "Latest videos";
                const items = parseItems(section);
                if (items.length) data[name] = items;
            });
            if (!Object.keys(data).length) {
                const items = parseItems(doc);
                if (items.length) data["Latest videos"] = items;
            }
            if (!Object.keys(data).length) {
                return cb({ success: false, errorCode: "PARSE_ERROR", message: "Không tìm thấy video" });
            }
            cb({ success: true, data });
        } catch (e) {
            cb({ success: false, errorCode: "HOME_ERROR", message: String(e?.message || e) });
        }
    }

    async function search(query, cb) {
        try {
            const url = `${BASE_URL}/?s=${encodeURIComponent(query)}`;
            const res = await http_get(url, HEADERS);
            if (!res?.body) return cb({ success: false, errorCode: "SITE_OFFLINE" });
            cb({ success: true, data: parseItems(await parseHtml(res.body)) });
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: String(e?.message || e) });
        }
    }

    async function load(url, cb) {
        try {
            const res = await http_get(url, HEADERS);
            if (!res?.body) return cb({ success: false, errorCode: "SITE_OFFLINE" });

            const doc = await parseHtml(res.body);
            const title = doc.querySelector(".entry-title")?.textContent?.trim()
                || doc.querySelector("meta[property='og:title']")?.getAttribute("content")?.trim();
            if (!title) return cb({ success: false, errorCode: "PARSE_ERROR", message: "Không tìm thấy tiêu đề video" });

            const posterUrl = fixUrl(
                doc.querySelector("meta[itemprop='thumbnailUrl']")?.getAttribute("content")
                || doc.querySelector("meta[property='og:image']")?.getAttribute("content")
            );
            const description = doc.querySelector("meta[property='og:description']")?.getAttribute("content")?.trim() || "";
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
                    episodes: [new Episode({
                        name: title,
                        url,
                        season: 1,
                        episode: 1,
                        posterUrl: posterUrl || undefined
                    })]
                })
            });
        } catch (e) {
            cb({ success: false, errorCode: "LOAD_ERROR", message: String(e?.message || e) });
        }
    }

    async function loadStreams(url, cb) {
        try {
            const res = await http_get(url, { ...HEADERS, Referer: `${BASE_URL}/` });
            if (!res?.body) return cb({ success: false, errorCode: "SITE_OFFLINE" });

            const doc = await parseHtml(res.body);
            const iframeUrl = fixUrl(doc.querySelector(".responsive-player iframe[src]")?.getAttribute("src"), url);
            if (!iframeUrl) {
                return cb({ success: false, errorCode: "STREAM_NOT_FOUND", message: "Không tìm thấy player" });
            }

            const embed = new URL(iframeUrl);
            let playerUrl;
            if (embed.hostname === "hgcloud.to") {
                playerUrl = new URL(`${embed.pathname}${embed.search}`, PLAYER_BASE_URL).href;
            } else if (embed.hostname === "audinifer.com") {
                playerUrl = embed.href;
            } else {
                return cb({ success: false, errorCode: "UNSUPPORTED_PLAYER", message: "Player host chưa hỗ trợ" });
            }

            const playerRes = await http_get(playerUrl, {
                ...HEADERS,
                Referer: "https://hgcloud.to/"
            });
            if (!playerRes?.body) return cb({ success: false, errorCode: "PLAYER_OFFLINE" });

            const unpacked = unpackPlayerConfig(playerRes.body);
            const streams = extractStreamUrls(unpacked, playerUrl);
            if (!streams.length) {
                return cb({ success: false, errorCode: "STREAM_NOT_FOUND", message: "Không trích xuất được HLS" });
            }

            cb({
                success: true,
                data: streams.map(({ key, url: streamUrl }) => new StreamResult({
                    url: streamUrl,
                    source: `3xChina ${key.toUpperCase()}`,
                    quality: "Auto",
                    headers: {
                        "Referer": playerUrl,
                        "User-Agent": HEADERS["User-Agent"]
                    }
                }))
            });
        } catch (e) {
            cb({ success: false, errorCode: "STREAM_ERROR", message: String(e?.message || e) });
        }
    }

    globalThis.getHome = getHome;
    globalThis.search = search;
    globalThis.load = load;
    globalThis.loadStreams = loadStreams;
})();
