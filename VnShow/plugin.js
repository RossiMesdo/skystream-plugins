(function () {
    const BASE_URL = manifest.baseUrl.replace(/\/+$/, "");
    const API_URL = `${BASE_URL}/api/v1`;
    const HEADERS = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0 Safari/537.36",
        "Referer": `${BASE_URL}/`,
        "Accept": "application/json"
    };

    function buildApiUrl(path, params = {}) {
        const query = Object.entries(params)
            .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
            .join("&");
        return `${API_URL}/${path}${query ? `?${query}` : ""}`;
    }

    async function fetchJson(url) {
        const response = await http_get(url, HEADERS);
        if (!response?.body) throw new Error("VnShow không trả dữ liệu");
        return JSON.parse(response.body);
    }

    function fixUrl(value) {
        if (!value) return "";
        try {
            return new URL(value, BASE_URL).href;
        } catch (_) {
            return "";
        }
    }

    function getVideoId(value) {
        const input = String(value || "");
        const match = input.match(/\/(?:w|videos\/watch)\/([^/?#]+)/i);
        return decodeURIComponent(match?.[1] || input);
    }

    function getVideoUrl(video) {
        const id = video.shortUUID || video.uuid;
        return id ? `${BASE_URL}/w/${encodeURIComponent(id)}` : "";
    }

    function getPosterUrl(video) {
        const thumbnails = Array.isArray(video.thumbnails) ? video.thumbnails : [];
        const thumbnail = thumbnails.reduce((best, item) => {
            const area = (Number(item.width) || 0) * (Number(item.height) || 0);
            const bestArea = (Number(best?.width) || 0) * (Number(best?.height) || 0);
            return area > bestArea ? item : best;
        }, null);
        return fixUrl(thumbnail?.fileUrl || video.thumbnailPath || video.previewPath);
    }

    function parseItems(videos) {
        if (!Array.isArray(videos)) return [];
        const seen = new Set();
        return videos.flatMap(video => {
            const title = String(video?.name || "").trim();
            const url = getVideoUrl(video);
            if (!title || !url || seen.has(url)) return [];
            seen.add(url);
            return [new MultimediaItem({
                title,
                url,
                posterUrl: getPosterUrl(video),
                type: "movie",
                duration: video.duration ? Math.ceil(video.duration / 60) : undefined,
                isAdult: true,
                contentRating: "18+"
            })];
        });
    }

    async function getHome(cb) {
        try {
            const result = await fetchJson(buildApiUrl("videos", {
                count: 24,
                sort: "-publishedAt",
                nsfw: "both",
                isLive: "false"
            }));
            const items = parseItems(result.data);
            if (!items.length) {
                return cb({ success: false, errorCode: "PARSE_ERROR", message: "Không tìm thấy video" });
            }
            cb({ success: true, data: { "Mới cập nhật": items } });
        } catch (e) {
            cb({ success: false, errorCode: "HOME_ERROR", message: String(e?.message || e) });
        }
    }

    async function search(query, cb) {
        try {
            const result = await fetchJson(buildApiUrl("search/videos", {
                search: query,
                count: 24,
                sort: "-publishedAt",
                nsfw: "both"
            }));
            cb({ success: true, data: parseItems(result.data) });
        } catch (e) {
            cb({ success: false, errorCode: "SEARCH_ERROR", message: String(e?.message || e) });
        }
    }

    async function load(url, cb) {
        try {
            const id = getVideoId(url);
            if (!id) return cb({ success: false, errorCode: "INVALID_URL" });
            const video = await fetchJson(`${API_URL}/videos/${encodeURIComponent(id)}`);
            const title = String(video.name || "").trim();
            if (!title) {
                return cb({ success: false, errorCode: "PARSE_ERROR", message: "Không tìm thấy tiêu đề video" });
            }

            const videoUrl = getVideoUrl(video) || url;
            const posterUrl = getPosterUrl(video);
            let recommendations = [];
            try {
                const related = await fetchJson(buildApiUrl("search/videos", {
                    search: title,
                    count: 24,
                    sort: "-publishedAt",
                    nsfw: "both"
                }));
                recommendations = parseItems(related.data)
                    .filter(item => getVideoId(item.url) !== id)
                    .slice(0, 20);
            } catch (error) {
                console.warn("Unable to load VnShow related videos:", error);
            }
            cb({
                success: true,
                data: new MultimediaItem({
                    title,
                    url: videoUrl,
                    posterUrl,
                    description: video.description || video.truncatedDescription || "",
                    type: "movie",
                    duration: video.duration ? Math.ceil(video.duration / 60) : undefined,
                    isAdult: true,
                    contentRating: "18+",
                    recommendations: recommendations.length ? recommendations : undefined,
                    episodes: [new Episode({
                        name: title,
                        url: videoUrl,
                        season: 1,
                        episode: 1,
                        runtime: video.duration ? Math.ceil(video.duration / 60) : undefined,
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
            const id = getVideoId(url);
            if (!id) return cb({ success: false, errorCode: "INVALID_URL" });
            const video = await fetchJson(`${API_URL}/videos/${encodeURIComponent(id)}`);
            const streams = [];
            const seen = new Set();

            function addStream(streamUrl, source, quality) {
                const resolvedUrl = fixUrl(streamUrl);
                if (!resolvedUrl || seen.has(resolvedUrl)) return;
                seen.add(resolvedUrl);
                streams.push(new StreamResult({
                    url: resolvedUrl,
                    source,
                    quality,
                    headers: { "Referer": `${BASE_URL}/` }
                }));
            }

            for (const playlist of video.streamingPlaylists || []) {
                if (playlist.playlistUrl) {
                    addStream(playlist.playlistUrl, "VnShow HLS", "Auto");
                }
            }
            for (const file of video.files || []) {
                const label = String(file.resolution?.label || "");
                if (!file.fileUrl || /audio|only/i.test(label)) continue;
                const quality = Number.parseInt(label.match(/\d+/)?.[0] || "", 10) || undefined;
                addStream(file.fileUrl, quality ? `VnShow ${quality}p` : "VnShow MP4", quality);
            }

            if (!streams.length) {
                return cb({ success: false, errorCode: "STREAM_NOT_FOUND", message: "Video chưa có luồng phát" });
            }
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
