// 主题入口:红白机像素风
// site.yml 的 theme: pixel 时,由 virtual:site-theme 引入本文件
// 仅保留首屏拉丁标题/标语所需的 latin 子集,避免西里尔/希腊等小字集被内联进阻塞 CSS
import '@fontsource/press-start-2p/latin.css';
import './style.css';

// 正文的中西文像素字体(子集化 WOFF2)与代码字体(Fira Code)均在首屏后异步加载,
// 避免阻塞首屏主样式与渲染
void import('./fonts');
