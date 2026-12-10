import {
  Component,
  type ReactNode,
  Suspense,
  useEffect,
  useState,
} from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import './App.css';
import Analytics from './components/Analytics';
import BackToTop from './components/BackToTop';
import EasterEggs from './components/EasterEggs';
import KeyboardShortcuts from './components/KeyboardShortcuts';
import { lazyRoute } from './data/lazyRoute';
import { posts } from './data/posts';
import { installLinkPrefetch, runAfterLoad, warmOnIdle } from './data/prefetch';
import { site } from './data/site';
import Home from './views/Home';

// 音乐挂件(APlayer)是个固定层,单独切一个 chunk 且等首屏 load 后再加载,
// 避免在 HTTP/1.1 下与首屏样式、字体和封面图抢连接
const MusicDock = lazyRoute(() => import('./components/MusicDock'));
// 非首页路由与文章页(含 marked + highlight.js)全部按需懒加载,减轻首屏入口体积
const Post = lazyRoute(() => import('./views/Post'));
const About = lazyRoute(() => import('./views/About'));
const Tags = lazyRoute(() => import('./views/Tags'));
const Search = lazyRoute(() => import('./views/Search'));
const Categories = lazyRoute(() => import('./views/Categories'));
const Category = lazyRoute(() => import('./views/Category'));
const Archive = lazyRoute(() => import('./views/Archive'));
const Random = lazyRoute(() => import('./views/Random'));
const Tools = lazyRoute(() => import('./views/Tools'));
const NotFound = lazyRoute(() => import('./views/NotFound'));
const Links = lazyRoute(() => import('./views/Links'));

interface RouteBoundaryProps {
  children: ReactNode;
}

interface RouteBoundaryState {
  failed: boolean;
}

// 兜底路由级异常(如断网或发版后分片 404 且已刷新过一次),不让单个路由异常把整个站点卸载成白屏
class RouteErrorBoundary extends Component<
  RouteBoundaryProps,
  RouteBoundaryState
> {
  state: RouteBoundaryState = { failed: false };

  static getDerivedStateFromError(): RouteBoundaryState {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="route-error" role="alert">
          <p>页面资源加载失败，可能是网络波动或站点刚完成更新。</p>
          <button
            type="button"
            className="route-error-btn"
            onClick={() => window.location.reload()}
          >
            刷新页面
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  const stored = localStorage.getItem('theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

// 路由切换时回到页面顶部(react-router 没有内置的滚动复位,手动实现)
function ScrollToTop() {
  const { pathname } = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname 不在闭包里读取,这里仅作为"路由变了"的触发器
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [musicReady, setMusicReady] = useState(() =>
    site.music ? document.readyState === 'complete' : false,
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  // 跳转意图预取:悬停/聚焦文章链接时先取那一篇(正文 chunk + 文章页 chunk),
  // 首屏 load 完成后在空闲时再预热文章页 chunk 与首页最新三篇,并挂载音乐挂件
  useEffect(() => {
    const stopPrefetch = installLinkPrefetch();
    const onHome = window.location.pathname === import.meta.env.BASE_URL;
    const stopWarm = warmOnIdle(
      onHome ? posts.slice(0, 3).map((post) => post.slug) : [],
    );
    const stopMusic = site.music
      ? runAfterLoad(() => setMusicReady(true))
      : () => {};
    return () => {
      stopPrefetch();
      stopWarm();
      stopMusic();
    };
  }, []);

  return (
    <>
      <div className="page">
        {/* 跳转到正文:键盘 / 读屏用户不用把整个导航条 Tab 一遍 */}
        <a className="skip-link" href="#main">
          跳到正文
        </a>
        <ScrollToTop />

        <header className="header">
          <div className="container header-inner">
            <Link to="/" className="brand">
              {site.name}
              <span className="brand-dot">.</span>
            </Link>
            <nav className="nav">
              <NavLink to="/" end className="nav-link">
                首页
              </NavLink>
              <NavLink to="/search" className="nav-link">
                搜索
              </NavLink>
              <NavLink to="/tags" className="nav-link">
                标签
              </NavLink>
              <NavLink to="/categories" className="nav-link">
                分类
              </NavLink>
              <NavLink to="/archive" className="nav-link">
                归档
              </NavLink>
              <NavLink to="/tools" className="nav-link">
                工具
              </NavLink>
              <a
                href="https://dsh.bitecss.cn/"
                target="_blank"
                rel="noopener noreferrer"
                className="nav-link"
                title="KongValley · Flutter 作品集 | 十款纯本地跨平台应用"
              >
                作品
              </a>
              <NavLink to="/about" className="nav-link">
                关于
              </NavLink>
              <button
                type="button"
                className="theme-toggle"
                title={theme === 'dark' ? '切换到白天模式' : '切换到夜晚模式'}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? '昼' : '夜'}
              </button>
            </nav>
          </div>
        </header>

        <main className="main" id="main">
          <div className="container">
            <RouteErrorBoundary key={pathname}>
              <Suspense fallback={<p className="route-loading">LOADING…</p>}>
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/post/*" element={<Post />} />
                  <Route path="/tags" element={<Tags />} />
                  <Route path="/categories" element={<Categories />} />
                  <Route path="/categories/:name" element={<Category />} />
                  <Route path="/archive" element={<Archive />} />
                  <Route path="/search" element={<Search />} />
                  <Route path="/tools" element={<Tools />} />
                  <Route path="/random" element={<Random />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/links" element={<Links />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </RouteErrorBoundary>
          </div>
        </main>

        <footer className="footer">
          <div className="container">
            <p className="footer-links">
              {/* 订阅入口放页脚:feed.xml / atom.xml 是构建期产物,直接静态链接即可 */}
              <a href={`${import.meta.env.BASE_URL}feed.xml`}>RSS</a>
              <span aria-hidden="true">·</span>
              <a href={`${import.meta.env.BASE_URL}atom.xml`}>Atom</a>
              <span aria-hidden="true">·</span>
              <a href={`${import.meta.env.BASE_URL}sitemap.xml`}>Sitemap</a>
              <span aria-hidden="true">·</span>
              <Link to="/links">友链</Link>
            </p>
            <p className="footer-en pixel-en">
              © {site.since} {site.author} · POWERED BY REACT × VITE · HOSTED ON
              GITHUB PAGES <span className="heart">♥</span>
            </p>
          </div>
        </footer>
      </div>

      {/* 固定层挂件放在 .page 外面:宽屏放大是给 .page 加 zoom 的,挂件跟着放大会糊成一团 */}
      <BackToTop />
      <KeyboardShortcuts />
      <EasterEggs />
      <Analytics />
      {musicReady && (
        <Suspense fallback={null}>
          <MusicDock />
        </Suspense>
      )}
    </>
  );
}
