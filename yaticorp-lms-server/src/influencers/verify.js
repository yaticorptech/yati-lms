/**
 * Checking an influencer's channels (2026-11-24, the user: "when super admin click verify data if exists and
 * followers how much"). Runs by itself when an application is sent, and again when a super admin clicks Verify.
 *
 *   YouTube   — the official YouTube Data API (YOUTUBE_API_KEY): exists, name, subscribers, videos, views.
 *   Instagram — Instagram has no public API for other people's accounts, so this reads the public profile the
 *               way the website does. It works for most public accounts but Instagram can refuse it; then the
 *               result says so and the admin opens the link by hand.
 *   LinkedIn, Facebook — both block automatic checks; shown as "check by hand" with the link.
 *
 * Each result: { status: 'found' | 'not_found' | 'private' | 'unavailable' | 'manual' | 'error', … numbers }.
 */
const axios = require('axios');

const YT = 'https://www.googleapis.com/youtube/v3';
const TIMEOUT = 10000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const toUrl = (raw) => { try { return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; } };
const num = (v) => (v == null || v === '' ? null : Number(v));

// ── YouTube ─────────────────────────────────────────────────────────────────
/** A YouTube link → how to look the channel up. */
const youtubeTarget = (raw) => {
    const u = toUrl(raw);
    if (!u) return null;
    const host = u.hostname.replace(/^(www\.|m\.)/, '');
    const seg = u.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be' && seg[0]) return { video: seg[0] };
    if (u.searchParams.get('v')) return { video: u.searchParams.get('v') };
    if (seg[0]?.startsWith('@')) return { handle: decodeURIComponent(seg[0]) };
    if (seg[0] === 'channel' && seg[1]) return { id: seg[1] };
    if (seg[0] === 'user' && seg[1]) return { username: seg[1] };
    if ((seg[0] === 'c' && seg[1]) || (seg[0] && !['watch', 'shorts', 'playlist', 'results'].includes(seg[0]))) return { search: seg[0] === 'c' ? seg[1] : seg[0] };
    if (seg[0] === 'shorts' && seg[1]) return { video: seg[1] };
    return null;
};

/** YouTube's topic tags (Wikipedia links) → our content categories, most specific first. */
const TOPIC_CATEGORY = [
    [/Video_game|_game$|Role-playing_video_game|Strategy_video_game/i, 'Gaming'],
    [/Knowledge|Education/i, 'Education'],
    [/Technology/i, 'Technology'],
    [/Business|Finance/i, 'Finance'],
    [/Health|Physical_fitness/i, 'Health & fitness'],
    [/Food/i, 'Food'],
    [/Tourism|Travel/i, 'Travel'],
    [/Lifestyle|Fashion|Hobby|Pet|Physical_attractiveness|Vehicle/i, 'Lifestyle'],
    [/Entertainment|Music|Film|Television|Humour|Performing_arts|Sport|Movies/i, 'Entertainment']
];
const categoryOf = (topics = []) => {
    const names = topics.map((t) => decodeURIComponent(String(t).split('/').pop() || ''));
    for (const [re, cat] of TOPIC_CATEGORY) if (names.some((n) => re.test(n))) return cat;
    return '';
};

/** The channel's latest uploads with their numbers (3 quota units): for the admin's check only. */
const recentUploads = async (key, uploads, n = 6) => {
    if (!uploads) return null;
    try {
        const items = (await axios.get(`${YT}/playlistItems`, { params: { key, part: 'contentDetails', playlistId: uploads, maxResults: n }, timeout: TIMEOUT })).data.items || [];
        const ids = items.map((x) => x.contentDetails?.videoId).filter(Boolean);
        if (!ids.length) return [];
        const vids = (await axios.get(`${YT}/videos`, { params: { key, part: 'snippet,statistics', id: ids.join(',') }, timeout: TIMEOUT })).data.items || [];
        return vids.map((v) => ({
            id: v.id, title: v.snippet?.title || '', publishedAt: v.snippet?.publishedAt || null,
            thumbnail: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || '',
            views: num(v.statistics?.viewCount), likes: num(v.statistics?.likeCount), comments: num(v.statistics?.commentCount),
            url: `https://www.youtube.com/watch?v=${v.id}`
        })).sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));
    } catch { return null; }
};

const checkYouTube = async (link, { recent = false, search = false } = {}) => {
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) return { status: 'error', message: 'YouTube checking is not set up on the server (YOUTUBE_API_KEY).' };
    const t = youtubeTarget(link);
    if (!t) return { status: 'not_found', message: 'This link does not point to a YouTube channel.' };
    try {
        const params = { key, part: recent ? 'snippet,statistics,topicDetails,contentDetails' : 'snippet,statistics,topicDetails' };
        if (t.video) {
            const v = (await axios.get(`${YT}/videos`, { params: { key, part: 'snippet', id: t.video }, timeout: TIMEOUT })).data.items?.[0];
            if (!v) return { status: 'not_found', message: 'No YouTube video or channel at this link.' };
            params.id = v.snippet.channelId;
        } else if (t.handle) params.forHandle = t.handle;
        else if (t.id) params.id = t.id;
        else if (t.username) params.forUsername = t.username;
        else {
            // A /c/name or bare-name link: try it as an @handle first (1 quota unit). YouTube's search costs 100 units
            // of the 10,000 a day, so only the admin's check falls back to it, never the live check while typing.
            const byHandle = (await axios.get(`${YT}/channels`, { params: { key, part: 'id', forHandle: `@${t.search}` }, timeout: TIMEOUT })).data.items?.[0];
            if (byHandle) params.id = byHandle.id;
            else if (!search) return { status: 'unavailable', message: 'Use your channel’s @handle link, e.g. youtube.com/@yourchannel.' };
            else {
                const s = (await axios.get(`${YT}/search`, { params: { key, part: 'snippet', type: 'channel', q: t.search, maxResults: 1 }, timeout: TIMEOUT })).data.items?.[0];
                if (!s) return { status: 'not_found', message: 'No YouTube channel found for this link.' };
                params.id = s.snippet.channelId;
            }
        }
        const ch = (await axios.get(`${YT}/channels`, { params, timeout: TIMEOUT })).data.items?.[0];
        if (!ch) return { status: 'not_found', message: 'No YouTube channel found for this link.' };
        const st = ch.statistics || {};
        const latest = recent ? await recentUploads(key, ch.contentDetails?.relatedPlaylists?.uploads) : null;
        const withViews = (latest || []).filter((v) => typeof v.views === 'number');
        const avgRecentViews = withViews.length ? Math.round(withViews.reduce((n, v) => n + v.views, 0) / withViews.length) : null;
        const engaged = withViews.filter((v) => v.views > 0);
        const engagement = engaged.length ? Math.round((engaged.reduce((n, v) => n + ((v.likes || 0) + (v.comments || 0)) / v.views, 0) / engaged.length) * 10000) / 100 : null;
        return {
            ...(recent ? { recentVideos: latest, avgRecentViews, engagement, description: (ch.snippet?.description || '').slice(0, 600) } : {}),
            status: 'found',
            name: ch.snippet?.title || '',
            handle: ch.snippet?.customUrl || '',
            picture: ch.snippet?.thumbnails?.default?.url || '',
            pictureHigh: ch.snippet?.thumbnails?.high?.url || ch.snippet?.thumbnails?.medium?.url || ch.snippet?.thumbnails?.default?.url || '',
            followers: st.hiddenSubscriberCount ? null : num(st.subscriberCount),
            followersHidden: !!st.hiddenSubscriberCount,
            posts: num(st.videoCount),
            views: num(st.viewCount),
            createdAt: ch.snippet?.publishedAt || null,
            country: ch.snippet?.country || '',
            category: categoryOf(ch.topicDetails?.topicCategories),
            topics: (ch.topicDetails?.topicCategories || []).map((t) => decodeURIComponent(t.split('/').pop()).replace(/_/g, ' ')),
            url: `https://www.youtube.com/channel/${ch.id}`
        };
    } catch (err) {
        const reason = err.response?.data?.error?.errors?.[0]?.reason;
        if (reason === 'quotaExceeded') return { status: 'error', message: 'The YouTube API quota for today is used up. Try again tomorrow.' };
        return { status: 'error', message: 'YouTube could not be reached just now. Try again.' };
    }
};

// ── Instagram ───────────────────────────────────────────────────────────────
const instagramUser = (raw) => {
    const u = toUrl(raw);
    const seg = u?.pathname.split('/').filter(Boolean) || [];
    const name = seg[0];
    if (!name || ['p', 'reel', 'reels', 'stories', 'explore', 'accounts'].includes(name)) return null;
    return /^[A-Za-z0-9._]{1,30}$/.test(name) ? name.toLowerCase() : null;
};

/** "1.2M" / "12,345" / "3K" → a number. */
const parseCount = (s) => {
    const m = String(s).replace(/,/g, '').match(/^([\d.]+)\s*([KMB])?$/i);
    if (!m) return null;
    const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1;
    return Math.round(Number(m[1]) * mult);
};

const checkInstagram = async (link) => {
    const username = instagramUser(link);
    if (!username) return { status: 'not_found', message: 'This link does not point to an Instagram profile.' };
    const url = `https://www.instagram.com/${username}/`;
    // 1) The JSON the Instagram website itself reads.
    try {
        const r = await axios.get('https://i.instagram.com/api/v1/users/web_profile_info/', {
            params: { username },
            headers: { 'x-ig-app-id': '936619743392459', 'User-Agent': UA, Accept: 'application/json' },
            timeout: TIMEOUT,
            validateStatus: (s) => s < 500
        });
        if (r.status === 404) return { status: 'unavailable', handle: `@${username}`, message: 'Instagram didn’t share this profile automatically. Our team will check it by hand.', url };
        const user = r.data?.data?.user;
        // An empty answer is how Instagram often refuses servers, not proof the account is missing: try the page.
        if (user) {
            return {
                status: user.is_private ? 'private' : 'found',
                name: user.full_name || '',
                handle: `@${user.username}`,
                picture: user.profile_pic_url || '',
                followers: num(user.edge_followed_by?.count),
                following: num(user.edge_follow?.count),
                posts: num(user.edge_owner_to_timeline_media?.count),
                verified: !!user.is_verified,
                business: !!(user.is_business_account || user.is_professional_account),
                category: user.category_name || '',
                message: user.is_private ? 'The account exists but is private.' : '',
                url
            };
        }
    } catch { /* try the page */ }
    // 2) The public profile page's summary line: "12.3K Followers, 210 Following, 85 Posts - …".
    try {
        const r = await axios.get(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }, timeout: TIMEOUT, validateStatus: (s) => s < 500, maxRedirects: 3 });
        if (r.status === 404) return { status: 'unavailable', handle: `@${username}`, message: 'Instagram didn’t share this profile automatically. Our team will check it by hand.', url };
        const html = String(r.data || '');
        const desc = html.match(/<meta[^>]+(?:property|name)="(?:og:)?description"[^>]+content="([^"]+)"/i)?.[1] || '';
        const m = desc.match(/([\d.,]+[KMB]?)\s+Followers,\s+([\d.,]+[KMB]?)\s+Following,\s+([\d.,]+[KMB]?)\s+Posts/i);
        if (m) {
            const name = desc.match(/from\s+(.+?)\s+\(@/i)?.[1] || '';
            return { status: 'found', name, handle: `@${username}`, followers: parseCount(m[1]), following: parseCount(m[2]), posts: parseCount(m[3]), approximate: /[KMB]/i.test(m[1]), url };
        }
        if (/Page Not Found|Sorry, this page isn&#039;t available|this page isn't available/i.test(html)) {
            return { status: 'unavailable', handle: `@${username}`, message: 'Instagram didn’t share this profile automatically. Our team will check it by hand.', url };
        }
    } catch { /* fall through */ }
    return { status: 'unavailable', handle: `@${username}`, message: 'Instagram refused the automatic check. Open the link to check it by hand.', url };
};

// ── Everything ──────────────────────────────────────────────────────────────
const AUDIENCE_RANGE = {
    'Under 10K': [0, 10e3], '10K – 50K': [10e3, 50e3], '50K – 100K': [50e3, 100e3],
    '100K – 500K': [100e3, 500e3], '500K – 1M': [500e3, 1e6], '1M+': [1e6, Infinity]
};

/** All of an influencer's links → { checkedAt, results: { instagram, youtube, linkedin, facebook }, totalFollowers, audienceMatch }. */
const verifyInfluencer = async (inf) => {
    const s = inf.profile?.socials || {};
    const [instagram, youtube] = await Promise.all([
        s.instagram ? checkInstagram(s.instagram) : null,
        s.youtube ? checkYouTube(s.youtube, { recent: true, search: true }) : null
    ]);
    const manual = (link) => (link ? { status: 'manual', message: 'This site blocks automatic checks. Open the link to check it by hand.', url: link } : null);
    const results = { instagram, youtube, linkedin: manual(s.linkedin), facebook: manual(s.facebook) };
    const counted = [instagram, youtube].filter((r) => r && typeof r.followers === 'number');
    const totalFollowers = counted.length ? counted.reduce((n, r) => n + r.followers, 0) : null;
    let audienceMatch = 'unknown';
    const range = AUDIENCE_RANGE[inf.profile?.audienceSize];
    if (range && totalFollowers != null) audienceMatch = totalFollowers >= range[0] ? 'ok' : 'lower';
    return { checkedAt: new Date(), results, totalFollowers, audienceMatch };
};

module.exports = { verifyInfluencer, checkInstagram, checkYouTube };
