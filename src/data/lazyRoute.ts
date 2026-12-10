import { type ComponentType, lazy } from 'react';

const RELOAD_KEY = 'viteblog-chunk-reload';
const RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /unable to preload css/i,
  /chunkloaderror/i,
];

/** 识别发版后旧页面请求失效分片(404)或动态 import 预加载失败引发的错误 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : String(error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export interface ReloadContext {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  pathname?: string;
  search?: string;
  reload?: () => void;
  now?: number;
}

/**
 * 遇到过期分片时自动刷新一次页面以拉取最新 index.html。
 * 用 sessionStorage 记录「当前路由 + 时间戳」防止断网时无限刷新循环。
 * 返回 true 表示已触发刷新;返回 false 表示短时间内已刷新过,交给错误边界兜底。
 */
export function reloadOnceForChunkError(ctx: ReloadContext = {}): boolean {
  const storage =
    ctx.storage !== undefined
      ? ctx.storage
      : typeof sessionStorage !== 'undefined'
        ? sessionStorage
        : null;
  const pathname =
    ctx.pathname ??
    (typeof window !== 'undefined' ? window.location.pathname : '');
  const search =
    ctx.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const reload =
    ctx.reload ??
    (() => {
      if (typeof window !== 'undefined') window.location.reload();
    });
  const now = ctx.now ?? Date.now();
  const routeKey = `${pathname}${search}`;

  try {
    const raw = storage?.getItem(RELOAD_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { route?: string; at?: number };
      if (
        parsed.route === routeKey &&
        typeof parsed.at === 'number' &&
        now - parsed.at < RELOAD_COOLDOWN_MS
      ) {
        return false;
      }
    }
    storage?.setItem(RELOAD_KEY, JSON.stringify({ route: routeKey, at: now }));
  } catch {
    // 隐私模式禁用 sessionStorage 时直接放弃自动刷新,避免潜在死循环
    return false;
  }

  reload();
  return true;
}

/**
 * 监听 Vite 的 vite:preloadError 事件:
 * 站点重新部署后,用户开着的旧标签页再切路由时旧 hash 分片会 404,
 * 这里拦截事件并自动刷新一次以无缝切到新版本资源。
 */
export function installChunkErrorRecovery(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadOnceForChunkError()) {
      event.preventDefault();
    }
  });
}

/**
 * 带过期分片自愈的 React.lazy 包装:
 * 若动态 import 因旧分片 404 失败且触发了自动刷新,返回永不 settle 的 Promise
 * 让 Suspense 保持加载态直到浏览器完成刷新,避免先闪一下白屏或错误页。
 */
export function lazyRoute<T extends ComponentType<Record<string, never>>>(
  loader: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await loader();
    } catch (error) {
      if (isChunkLoadError(error) && reloadOnceForChunkError()) {
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
