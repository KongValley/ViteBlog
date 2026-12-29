// 音乐歌单构建期解析的纯函数(不碰网络,方便单测)。

export const DEFAULT_METING_API =
  'https://api.injahow.cn/meting/?server=:server&type=:type&id=:id';

export function metingUrl(music) {
  const api = music.api || DEFAULT_METING_API;
  return api
    .replaceAll(':server', music.server)
    .replaceAll(':type', music.type)
    .replaceAll(':id', String(music.id));
}

// 网易云永久外链:本身不带签名不会过期,浏览器每次播放时由服务端实时 302 到当前有效的 CDN 地址。
// 直接写死 m7xx.music.126.net 的签名直链大约 20 分钟后就会过期,不能放进静态 JSON。
export function neteaseOuterUrl(id) {
  return `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(String(id))}.mp3`;
}

export function toHttps(url) {
  return typeof url === 'string' ? url.replace(/^http:\/\//, 'https://') : '';
}

export function extractNeteaseId(song) {
  for (const field of ['url', 'lrc']) {
    const raw = song?.[field];
    if (typeof raw !== 'string' || raw === '') continue;
    try {
      const id = new URL(raw).searchParams.get('id') ?? '';
      if (/^\d+$/.test(id)) return id;
    } catch {
      // 不是合法 URL 就继续看下一个字段
    }
  }
  if (typeof song?.id === 'number' && Number.isInteger(song.id)) {
    return String(song.id);
  }
  if (typeof song?.id === 'string' && /^\d+$/.test(song.id)) return song.id;
  return null;
}

export function normalizeMetingSong(song) {
  if (typeof song !== 'object' || song === null) return null;
  const name = String(song.name ?? song.title ?? '').trim() || '未知曲目';
  const artist = String(song.artist ?? song.author ?? '').trim();
  const url = typeof song.url === 'string' ? song.url.trim() : '';
  const pic = toHttps(song.pic);
  if (!url) return null;
  return { name, artist, url, pic };
}

export function normalizeMusicConfig(raw) {
  if (typeof raw !== 'object' || raw === null) return null;
  const id =
    typeof raw.id === 'number'
      ? String(raw.id)
      : typeof raw.id === 'string'
        ? raw.id.trim()
        : '';
  if (!id) return null;
  const server =
    typeof raw.server === 'string' && raw.server.trim() !== ''
      ? raw.server.trim()
      : 'netease';
  const type = raw.type === 'playlist' ? 'playlist' : 'song';
  const api =
    typeof raw.api === 'string' && raw.api.trim() !== ''
      ? raw.api.trim()
      : DEFAULT_METING_API;
  const pinned = Array.isArray(raw.pinned)
    ? [
        ...new Set(
          raw.pinned
            .map((item) =>
              typeof item === 'number'
                ? String(item)
                : typeof item === 'string'
                  ? item.trim()
                  : '',
            )
            .filter(Boolean),
        ),
      ]
    : [];
  return { server, type, id, api, pinned };
}
