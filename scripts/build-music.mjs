// 构建期把 site.yml 的 music 段解析成静态歌单 public/music/playlist.json:
//
//   node scripts/build-music.mjs [--force]
//
// 为什么不把签名直链直接写进 JSON:
//   网易云 CDN 地址(m7xx.music.126.net/<时间戳>/...)的签名大约 20 分钟就过期,
//   烤进静态文件半小时后全站都没声音。这里网易云曲目统一存永久外链
//   https://music.163.com/song/media/outer/url?id=xxx.mp3 —— URL 本身永不过期,
//   浏览器每次播放时才实时 302 到当下有效的 CDN 地址。
//
// 构建期做的事:
//   1. 通过 Meting 接口拿歌单/单曲的候选列表与歌曲 ID(元数据接口正常,挂的是 QQ 音源解析);
//   2. 网易云曲目批量查一次 song/detail 补齐曲名、歌手、https 永久封面;
//   3. 逐首验证永久外链确实 302 到音频 CDN、且 https CDN 能返回音频流,剔除 VIP/无版权跳 404 的曲目;
//   4. 运行时 MusicDock 只 fetch 本地 public/music/playlist.json,不再在访客浏览器里请求第三方接口。
// 可选的 music.pinned(单曲 ID 列表)会按配置顺序排在歌单曲目之前,并自动去掉歌单里的重复项。
//
// 幂等与容错:
//   - 已提交的 public/music/playlist.json 与当前 server/type/id 一致且非空时直接跳过(零网络请求);
//   - 改了配置或加 --force 才重新解析;重新解析失败且已有同配置旧文件时保留旧文件,不拖垮整站构建。

import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseYaml } from 'yaml';
import {
  extractNeteaseId,
  metingUrl,
  neteaseOuterUrl,
  normalizeMetingSong,
  normalizeMusicConfig,
  toHttps,
} from './lib/music.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'public', 'music', 'playlist.json');
const FORCE = process.argv.includes('--force');

const NETEASE_HEADERS = {
  Referer: 'https://music.163.com/',
  'User-Agent': 'Mozilla/5.0 (compatible; ViteBlog-Build/1.0)',
};

const TIMEOUT_MS = 15000;
const CONCURRENCY = 6;

async function fetchJson(url, timeoutMs = TIMEOUT_MS) {
  const res = await fetch(url, {
    headers: NETEASE_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
  return res.json();
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run()),
  );
  return results;
}

async function fetchMetingList(music) {
  const data = await fetchJson(metingUrl(music), 20000);
  if (!Array.isArray(data)) {
    throw new Error(
      `Meting 返回非列表数据:${JSON.stringify(data).slice(0, 120)}`,
    );
  }
  return data.map(normalizeMetingSong).filter(Boolean);
}

async function fetchNeteaseDetails(ids) {
  const details = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const url = `https://music.163.com/api/song/detail?ids=${encodeURIComponent(JSON.stringify(chunk))}`;
    const data = await fetchJson(url);
    for (const song of data?.songs ?? []) {
      if (song && Number.isInteger(song.id)) {
        details.set(String(song.id), {
          name: String(song.name ?? '').trim(),
          artist: Array.isArray(song.artists)
            ? song.artists
                .map((a) => a?.name ?? '')
                .filter(Boolean)
                .join('/')
            : '',
          pic: toHttps(song.album?.picUrl ?? ''),
        });
      }
    }
  }
  return details;
}

// 验证永久外链确实跳到了网易云音频 CDN,且升级成 https 后能拿到音频流(浏览器遇到 http 音频会自动升级 https)
async function verifyOuterUrl(outerUrl) {
  try {
    const redirect = await fetch(outerUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: NETEASE_HEADERS,
      signal: AbortSignal.timeout(10000),
    });
    const location = redirect.headers.get('location') ?? '';
    if (redirect.status < 300 || redirect.status >= 400 || !location) {
      return false;
    }
    const target = new URL(toHttps(location));
    if (!target.hostname.endsWith('.126.net')) return false;

    const stream = await fetch(target, {
      headers: { ...NETEASE_HEADERS, Range: 'bytes=0-1023' },
      signal: AbortSignal.timeout(12000),
    });
    try {
      if (!stream.ok && stream.status !== 206) return false;
      const type = (stream.headers.get('content-type') ?? '').toLowerCase();
      return !type.includes('text/html');
    } finally {
      await stream.body?.cancel();
    }
  } catch {
    return false;
  }
}

async function resolveNetease(candidates, pinnedIds) {
  // 置顶单曲按 pinned 顺序排在最前;歌单里与置顶重复的 ID 跳过,保证整份歌单不重复
  const pinnedSet = new Set(pinnedIds);
  const pinnedEntries = pinnedIds.map((id) => ({
    id,
    song: { name: id, artist: '', url: neteaseOuterUrl(id), pic: '' },
  }));
  const playlistEntries = candidates
    .map((song) => ({
      song,
      id: extractNeteaseId({ url: song.url }),
    }))
    .filter((item) => item.id !== null && !pinnedSet.has(item.id));
  const allEntries = [...pinnedEntries, ...playlistEntries];

  const details = await fetchNeteaseDetails(
    allEntries.map((item) => item.id),
  ).catch((err) => {
    console.warn(
      `[build-music] 批量歌曲详情获取失败,回退用 Meting 元数据:${err.message}`,
    );
    return new Map();
  });

  const buildTrack = async ({ song, id }) => {
    const outerUrl = neteaseOuterUrl(id);
    const playable = await verifyOuterUrl(outerUrl);
    if (!playable) {
      console.warn(`[build-music] 跳过无法播放曲目 ${id}:${song.name}`);
      return null;
    }
    const detail = details.get(id);
    return {
      name: detail?.name || song.name,
      artist: detail?.artist || song.artist,
      url: outerUrl,
      pic: detail?.pic || song.pic,
    };
  };

  const [pinnedResolved, playlistResolved] = await Promise.all([
    mapPool(pinnedEntries, CONCURRENCY, buildTrack),
    mapPool(playlistEntries, CONCURRENCY, buildTrack),
  ]);
  return [
    ...pinnedResolved.filter(Boolean),
    ...playlistResolved.filter(Boolean),
  ];
}

async function resolveGeneric(music, candidates) {
  const playlistTracks = candidates.map((song) => ({
    name: song.name,
    artist: song.artist,
    url: song.url,
    pic: song.pic,
  }));
  if (music.pinned.length === 0) return playlistTracks;

  const pinnedTracks = await mapPool(music.pinned, CONCURRENCY, async (id) => {
    try {
      const list = await fetchMetingList({
        ...music,
        type: 'song',
        id,
      });
      const song = list[0];
      return song
        ? { name: song.name, artist: song.artist, url: song.url, pic: song.pic }
        : null;
    } catch {
      return null;
    }
  });
  return [...pinnedTracks.filter(Boolean), ...playlistTracks];
}

function isSameSource(file, music) {
  return (
    file &&
    file.server === music.server &&
    file.type === music.type &&
    String(file.id) === music.id &&
    JSON.stringify(file.pinned ?? []) === JSON.stringify(music.pinned ?? []) &&
    Array.isArray(file.tracks) &&
    file.tracks.length > 0
  );
}

async function readExisting() {
  try {
    return JSON.parse(await readFile(OUT, 'utf8'));
  } catch {
    return null;
  }
}

async function writePlaylist(music, tracks) {
  await mkdir(dirname(OUT), { recursive: true });
  const payload = {
    server: music.server,
    type: music.type,
    id: music.id,
    pinned: music.pinned,
    tracks,
  };
  await writeFile(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

async function main() {
  const site = parseYaml(await readFile(join(ROOT, 'site.yml'), 'utf8')) ?? {};
  const music = normalizeMusicConfig(site.music);
  if (!music) {
    if (existsSync(OUT)) await rm(OUT, { force: true });
    console.log('[build-music] site.yml 未配置 music.id,已移除静态歌单');
    return;
  }

  const existing = await readExisting();
  if (!FORCE && isSameSource(existing, music)) {
    console.log(
      `[build-music] 配置未变,沿用已有 public/music/playlist.json (${existing.tracks.length} 首;加 --force 可刷新)`,
    );
    return;
  }

  try {
    const candidates = await fetchMetingList(music);
    const tracks =
      music.server === 'netease'
        ? await resolveNetease(candidates, music.pinned)
        : await resolveGeneric(music, candidates);

    if (tracks.length === 0) {
      throw new Error('解析后可播放曲目为 0');
    }

    await writePlaylist(music, tracks);
    console.log(
      `[build-music] 已生成 public/music/playlist.json:共 ${tracks.length} 首可播(置顶 ${music.pinned.length} 首 + 歌单候选 ${candidates.length} 首)`,
    );
  } catch (err) {
    if (isSameSource(existing, music)) {
      console.warn(
        `[build-music] 重新解析失败(${err.message}),保留已有歌单 ${existing.tracks.length} 首`,
      );
      return;
    }
    await writePlaylist(music, []);
    console.error(`[build-music] 歌单解析失败:${err.message}`);
    if (FORCE) process.exit(1);
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((err) => {
    console.error(`[build-music] ${err.stack || err}`);
    process.exit(1);
  });
}
