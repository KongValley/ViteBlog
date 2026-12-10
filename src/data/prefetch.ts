// 站内跳转的预取:把「点进去之后才开始的两次串行请求」提前到悬停 / 页面空闲时。
//
// 文章页的路由 chunk(marked + highlight.js,约 70 KB)与每篇正文各自的 chunk
// 都是按需加载的(见 App.tsx 的 lazy 与 data/posts.ts 的 import.meta.glob),
// 不预取的话点开一篇文章要等「路由 chunk → 正文 chunk」两个串行请求,
// 这期间页面只有「正文加载中…」和一段还没排好的版式(目录列是空的)。
//
// 这里只做两件事:悬停/聚焦/按下时按 slug 预取那一篇;页面空闲时预热文章页 chunk。

import { loadPostContent } from './posts';

let postView: Promise<unknown> | undefined;
const warmed = new Set<string>();

/** 文章页路由 chunk(marked、highlight.js 与 Post.css 都在里面) */
export function prefetchPostView(): void {
  if (postView) return;
  postView = import('../views/Post').catch(() => {
    // 发版后旧分片可能 404:清掉缓存的失败 Promise,且不往控制台抛未捕获异常
    postView = undefined;
  });
}

/** 某一篇:文章页 chunk + 该文正文 chunk */
export function prefetchPost(slug: string): void {
  if (!slug || warmed.has(slug)) return;
  warmed.add(slug);
  prefetchPostView();
  void loadPostContent(slug).catch(() => {
    warmed.delete(slug);
  });
}

/** 等 window load 完成再执行回调(已加载则直接触发),避免和首屏资源抢带宽 */
export function runAfterLoad(
  callback: () => void,
  maxWaitMs = 4000,
): () => void {
  if (document.readyState === 'complete') {
    callback();
    return () => {};
  }
  let fired = false;
  let fallbackTimer = 0;
  const trigger = () => {
    if (fired) return;
    fired = true;
    window.removeEventListener('load', trigger);
    window.clearTimeout(fallbackTimer);
    callback();
  };
  window.addEventListener('load', trigger, { once: true });
  fallbackTimer = window.setTimeout(trigger, maxWaitMs);
  return () => {
    fired = true;
    window.removeEventListener('load', trigger);
    window.clearTimeout(fallbackTimer);
  };
}

/** 空闲时预热:等首屏 load 完成后再预取文章页 chunk 及指定几篇正文,避免 HTTP/1.1 下抢占首屏连接 */
export function warmOnIdle(slugs: string[] = []): () => void {
  let handle = 0;
  let usedIdle = false;
  const run = () => {
    prefetchPostView();
    for (const slug of slugs) prefetchPost(slug);
  };
  const stopAfterLoad = runAfterLoad(() => {
    if (typeof requestIdleCallback === 'function') {
      usedIdle = true;
      handle = requestIdleCallback(run, { timeout: 2000 });
      return;
    }
    handle = window.setTimeout(run, 800);
  });
  return () => {
    stopAfterLoad();
    if (!handle) return;
    if (usedIdle && typeof cancelIdleCallback === 'function') {
      cancelIdleCallback(handle);
    } else {
      window.clearTimeout(handle);
    }
  };
}

/** 从站内 <a> 里认出文章 slug;不是文章链接就返回空串 */
function slugOf(anchor: HTMLAnchorElement): string {
  if (anchor.target === '_blank' || anchor.hasAttribute('download')) return '';
  let url: URL;
  try {
    url = new URL(anchor.href, location.href);
  } catch {
    return '';
  }
  if (url.origin !== location.origin) return '';
  // BASE_URL 形如 /ViteBlog/,文章链接是 <base>post/<slug>
  const prefix = `${import.meta.env.BASE_URL}post/`;
  if (!url.pathname.startsWith(prefix)) return '';
  return decodeURIComponent(url.pathname.slice(prefix.length)).replace(
    /\/+$/,
    '',
  );
}

/**
 * 全局的「跳转意图」预取:指针悬停、键盘聚焦、手指按下时先取那一篇。
 * 用事件委托挂在 document 上,十个主题的首页卡片、归档、标签/分类页、
 * 文章底部的上下篇与相关推荐都自动受益,不用逐个链接改。
 */
export function installLinkPrefetch(): () => void {
  const onIntent = (event: Event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a');
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const slug = slugOf(anchor);
    if (slug) prefetchPost(slug);
  };
  const events = ['pointerover', 'pointerdown', 'focusin', 'touchstart'];
  for (const name of events) {
    document.addEventListener(name, onIntent, {
      capture: true,
      passive: true,
    });
  }
  return () => {
    for (const name of events) {
      document.removeEventListener(name, onIntent, { capture: true });
    }
  };
}
