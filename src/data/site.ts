// 站点配置统一来自项目根目录的 site.yml(由 vite.config.ts 注入)
// 这里只做默认值兜底:yml 里省略的字段会自动补全,配置文件可以写得很精简
import config from 'virtual:site-config';

// 可用主题:与 vite.config.ts 及 src/themes/ 目录保持一致
export const THEME_NAMES = [
  'pixel',
  'swiss',
  'editorial',
  'brutalist',
  'bento',
  'terminal',
  'glass',
  'ma',
  'blueprint',
  'noir',
] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

// 社交账号(「关于本站」页的联系卡片用)
export interface SocialLink {
  name: string;
  handle: string;
  url: string;
}

// 友链(/links 页面的卡片墙用)
export interface FriendLink {
  /** 站点名(必填) */
  name: string;
  /** 站点地址(必填) */
  url: string;
  /** 头像图片地址(可省;以 / 开头取 public/ 下的文件,留空则卡片用名称首字占位) */
  avatar: string;
  /** 一句话介绍(可省;留空则不显示) */
  desc: string;
}

// 音乐挂件(site.yml 的 music 段;不填就不显示播放器)
export interface MusicConfig {
  /** 平台:netease(网易云,推荐)/ tencent(QQ音乐)/ kugou / kuwo / baidu … */
  server: string;
  /** 取歌方式:song(单曲)/ playlist(歌单) */
  type: string;
  /** song 填歌曲 ID,playlist 填歌单 ID(对应平台页面 URL 里那串) */
  id: string;
  /** 可选:构建脚本拉歌单列表用的 Meting 接口模板(带 :server / :type / :id 占位符) */
  api?: string;
  /** 可选:置顶单曲 ID 列表,构建静态歌单时排在最前面 */
  pinned?: string[];
}

// 访问统计(site.yml 的 analytics 段;三样都空着就不加载任何统计脚本)
export interface AnalyticsConfig {
  /** GoatCounter 站点代码,如 my-blog(对应 https://my-blog.goatcounter.com) */
  goatcounter: string;
  /** 自建 Umami 的脚本地址,如 https://umami.example.com/script.js */
  umamiSrc: string;
  /** Umami 网站 ID */
  umamiId: string;
}

export interface Site {
  name: string;
  tagline: string;
  author: string;
  since: number;
  github: string;
  githubUser: string;
  avatar: string;
  theme: ThemeName;
  social: SocialLink[];
  friends: FriendLink[];
  music?: MusicConfig;
  analytics: AnalyticsConfig;
}

const defaults: Site = {
  name: 'BiteCss',
  tagline: '记录学习与生活',
  author: 'Blogger',
  since: new Date().getFullYear(),
  github: '',
  githubUser: '',
  avatar: '',
  theme: 'pixel',
  social: [],
  friends: [],
  analytics: { goatcounter: '', umamiSrc: '', umamiId: '' },
};

// yml 里写错主题名时兜底回像素风(vite 插件在构建期也会给出明确报错)
function normalizeTheme(raw: unknown): ThemeName {
  return typeof raw === 'string' &&
    (THEME_NAMES as readonly string[]).includes(raw)
    ? (raw as ThemeName)
    : 'pixel';
}

// yml 里的社交账号列表:丢掉 name 或 url 没填的项,顺序即展示顺序
function normalizeSocial(raw: unknown): SocialLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null,
    )
    .map((item) => ({
      name: typeof item.name === 'string' ? item.name.trim() : '',
      handle: typeof item.handle === 'string' ? item.handle.trim() : '',
      url: typeof item.url === 'string' ? item.url.trim() : '',
    }))
    .filter((item) => item.name !== '' && item.url !== '');
}

// yml 里的友链列表:丢掉 name 或 url 没填的项,顺序即展示顺序;
// avatar 与 desc 可省,缺了就是空串(Links 页据此决定画不画头像、写不写描述)
function normalizeFriends(raw: unknown): FriendLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null,
    )
    .map((item) => ({
      name: typeof item.name === 'string' ? item.name.trim() : '',
      url: typeof item.url === 'string' ? item.url.trim() : '',
      avatar: typeof item.avatar === 'string' ? item.avatar.trim() : '',
      desc: typeof item.desc === 'string' ? item.desc.trim() : '',
    }))
    .filter((item) => item.name !== '' && item.url !== '');
}

// yml 里的音乐配置:id 没填就当没配(整个挂件不渲染)。
// 真正的播放地址由 scripts/build-music.mjs 在构建期解析进静态 JSON,运行时不请求 Meting。
function normalizeMusic(raw: unknown): MusicConfig | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const item = raw as Record<string, unknown>;

  // 歌单 id 全是数字,YAML 会把它解析成 number(用户不会特意加引号),所以两种都收
  const id =
    typeof item.id === 'number'
      ? String(item.id)
      : typeof item.id === 'string'
        ? item.id.trim()
        : '';
  if (!id) return undefined;

  const server =
    typeof item.server === 'string' && item.server.trim() !== ''
      ? item.server.trim()
      : 'netease';
  const type =
    typeof item.type === 'string' && item.type.trim() === 'playlist'
      ? 'playlist'
      : 'song';
  const api = typeof item.api === 'string' ? item.api.trim() : '';
  const pinned = Array.isArray(item.pinned)
    ? item.pinned
        .map((v) => (typeof v === 'number' ? String(v) : String(v).trim()))
        .filter(Boolean)
    : [];
  return {
    server,
    type,
    id,
    ...(api ? { api } : {}),
    ...(pinned.length ? { pinned } : {}),
  };
}

// yml 里的统计配置:三个字段都当字符串收,空着就是没配
function normalizeAnalytics(raw: unknown): AnalyticsConfig {
  const empty: AnalyticsConfig = { goatcounter: '', umamiSrc: '', umamiId: '' };
  if (typeof raw !== 'object' || raw === null) return empty;
  const item = raw as Record<string, unknown>;
  const text = (key: 'goatcounter' | 'umamiSrc' | 'umamiId') =>
    typeof item[key] === 'string' ? (item[key] as string).trim() : '';
  return {
    goatcounter: text('goatcounter'),
    umamiSrc: text('umamiSrc'),
    umamiId: text('umamiId'),
  };
}

export const site: Site = {
  ...defaults,
  ...config,
  theme: normalizeTheme(config.theme),
  social: normalizeSocial(config.social),
  friends: normalizeFriends(config.friends),
  music: normalizeMusic(config.music),
  analytics: normalizeAnalytics(config.analytics),
};

// 未配置仓库地址时,用 GitHub 用户名拼一个
if (!site.github && site.githubUser) {
  site.github = `https://github.com/${site.githubUser}`;
}

// 未配置头像时,自动使用 GitHub 头像(60px 小图放大呈现像素颗粒感)
if (!site.avatar && site.githubUser) {
  site.avatar = `https://github.com/${site.githubUser}.png?size=60`;
}

// 以 / 开头的本地头像路径(public/ 目录下的文件)自动补全站点子路径(base)
if (site.avatar.startsWith('/')) {
  site.avatar = import.meta.env.BASE_URL.replace(/\/$/, '') + site.avatar;
}

// 友链头像同理:填本地文件时也要带上站点子路径,GitHub Pages 下才找得到
for (const friend of site.friends) {
  if (friend.avatar.startsWith('/')) {
    friend.avatar = import.meta.env.BASE_URL.replace(/\/$/, '') + friend.avatar;
  }
}
