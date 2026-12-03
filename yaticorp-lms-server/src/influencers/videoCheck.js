/**
 * "Retrieve details" for a published campaign video (2026-11-25): title, description, views, likes, comments,
 * published date and thumbnail.
 *
 *   YouTube   — the YouTube Data API (YOUTUBE_API_KEY), exact numbers.
 *   Instagram — the public post page (no API for other people's posts). Likes, comments and caption usually come
 *               through; reel play counts only sometimes. When a number is missing the admin types it in.
 *   Others    — not readable automatically; the admin opens the link and types the numbers.
 */
const axios = require('axios');

const TIMEOUT = 12000;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const toUrl = (raw) => { try { return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return null; } };
const decode = (s = '') => s.replace(/&quot;/g, '"').replace(/&#039;|&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** A link → { platform, id } or null. */
const identify = (raw) => {
    const u = toUrl(raw);
    if (!u) return null;
    const host = u.hostname.replace(/^(www\.|m\.)/, '');
    const seg = u.pathname.split('/').filter(Boolean);
    if (host === 'youtu.be' && seg[0]) return { platform: 'youtube', id: seg[0] };
    if (/(^|\.)youtube\.com$/.test(host)) {
        if (u.searchParams.get('v')) return { platform: 'youtube', id: u.searchParams.get('v') };
        if (['shorts', 'live', 'embed'].includes(seg[0]) && seg[1]) return { platform: 'youtube', id: seg[1] };
        return { platform: 'youtube', id: null };
    }
    if (/(^|\.)instagram\.com$/.test(host)) {
        const i = seg.findIndex((s) => ['p', 'reel', 'reels', 'tv'].includes(s));
        return { platform: 'instagram', id: i >= 0 ? seg[i + 1] : null };
    }
    if (/(^|\.)(facebook\.com|fb\.watch|fb\.com)$/.test(host)) return { platform: 'facebook', id: null };
    if (/(^|\.)linkedin\.com$/.test(host)) return { platform: 'linkedin', id: null };
    return { platform: 'other', id: null };
};

const youtube = async (id, url) => {
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) return { status: 'error', platform: 'youtube', url, message: 'YouTube checking is not set up on the server (YOUTUBE_API_KEY).' };
    if (!id) return { status: 'not_found', platform: 'youtube', url, message: 'This link does not point to a YouTube video.' };
    try {
        const v = (await axios.get('https://www.googleapis.com/youtube/v3/videos', { params: { key, id, part: 'snippet,statistics,contentDetails,status' }, timeout: TIMEOUT })).data.items?.[0];
        if (!v) return { status: 'not_found', platform: 'youtube', url, message: 'No public YouTube video at this link.' };
        const s = v.statistics || {}, sn = v.snippet || {};
        return {
            status: 'found', platform: 'youtube', url: `https://www.youtube.com/watch?v=${v.id}`,
            title: sn.title || '', description: sn.description || '', channel: sn.channelTitle || '', channelId: sn.channelId || '',
            publishedAt: sn.publishedAt || null, thumbnail: sn.thumbnails?.high?.url || sn.thumbnails?.default?.url || '',
            tags: sn.tags || [], duration: v.contentDetails?.duration || '', privacy: v.status?.privacyStatus || '',
            views: num(s.viewCount), likes: num(s.likeCount), comments: num(s.commentCount)
        };
    } catch (err) {
        const reason = err.response?.data?.error?.errors?.[0]?.reason;
        if (reason === 'quotaExceeded') return { status: 'error', platform: 'youtube', url, message: 'The YouTube API quota for today is used up. Try again tomorrow.' };
        return { status: 'error', platform: 'youtube', url, message: 'YouTube could not be reached just now. Try again.' };
    }
};

const instagram = async (code, url) => {
    if (!code) return { status: 'not_found', platform: 'instagram', url, message: 'This link does not point to an Instagram post or reel.' };
    const page = `https://www.instagram.com/reel/${code}/`;
    try {
        const r = await axios.get(page, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }, timeout: TIMEOUT, validateStatus: (s) => s < 500, maxRedirects: 3 });
        if (r.status === 404) return { status: 'not_found', platform: 'instagram', url, message: 'No Instagram post at this link.' };
        const html = String(r.data || '');
        const meta = (p) => decode(html.match(new RegExp(`<meta[^>]+property="${p}"[^>]+content="([^"]*)"`, 'i'))?.[1] || '');
        const desc = meta('og:description');
        const title = meta('og:title');
        const image = meta('og:image');
        // "1,234 likes, 56 comments - handle on March 3, 2026: "caption""
        const m = desc.match(/([\d.,]+[KMB]?)\s+likes?,\s+([\d.,]+[KMB]?)\s+comments?\s+-\s+(\S+)\s+on\s+([^:]+):\s*"?([\s\S]*?)"?\.?$/i);
        const count = (s) => { const x = String(s || '').replace(/,/g, '').match(/^([\d.]+)([KMB])?$/i); return x ? Math.round(Number(x[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[(x[2] || '').toUpperCase()] || 1)) : null; };
        const plays = html.match(/"(?:video_play_count|play_count|video_view_count)":\s*(\d+)/)?.[1];
        if (!desc && !title) return { status: 'unavailable', platform: 'instagram', url, message: 'Instagram refused the automatic check. Open the link and type the numbers.' };
        return {
            status: 'found', platform: 'instagram', url,
            title: title.replace(/\s*on Instagram.*$/i, '') || 'Instagram post',
            description: m ? m[5].trim() : desc,
            channel: m ? m[3] : '',
            publishedAt: m ? (Number.isNaN(Date.parse(m[4])) ? null : new Date(m[4])) : null,
            thumbnail: image,
            views: num(plays), likes: m ? count(m[1]) : null, comments: m ? count(m[2]) : null,
            message: plays ? '' : 'Instagram does not show reel views publicly. Type the view count from the creator’s insights.'
        };
    } catch {
        return { status: 'unavailable', platform: 'instagram', url, message: 'Instagram could not be reached. Open the link and type the numbers.' };
    }
};

/** A video link → its details, with status 'found' | 'not_found' | 'unavailable' | 'manual' | 'error'. */
const retrieveVideo = async (link) => {
    const t = identify(link);
    const checkedAt = new Date();
    if (!t) return { status: 'not_found', url: link, message: 'This is not a valid link.', checkedAt };
    let r;
    if (t.platform === 'youtube') r = await youtube(t.id, link);
    else if (t.platform === 'instagram') r = await instagram(t.id, link);
    else r = { status: 'manual', platform: t.platform, url: link, message: 'This site blocks automatic checks. Open the link and type the numbers.' };
    return { ...r, checkedAt };
};

module.exports = { retrieveVideo, identify };
