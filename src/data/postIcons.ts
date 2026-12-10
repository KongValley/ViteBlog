// 每篇文章的像素图标:首页卡片图标与构建期生成的封面共用这一套挑选规则,
// 于是同一篇文章在首页和封面/文章头图上看到的是同一个图案。
//
// 纯数据 + 纯函数,不碰 import.meta.env 之类 vite 专有的东西 ——
// 构建脚本(scripts/build-covers.mjs)要能直接用 node 导入它。

import { type SpriteName, sprites24 } from './pixelSprites.ts';

/** 可选图标池:就是 pixelSprites.ts 里的全部精灵,顺序即声明顺序 */
const postIcons = Object.keys(sprites24) as SpriteName[];

// 个别文章手动指定图标,覆盖哈希随机分配的结果
const iconOverrides: Record<string, SpriteName> = {
  'typescript/typescript-webpack': 'shield',
  'tool/自用代码提交格式': 'invader',
  'tool/Hexo引入mermaid': 'robot',
  'tool/Hexo外链播放器': 'cat',
  'typescript/typescript入门': 'wizard',
};

/** slug → 图标名:手动指定优先,否则按 slug 哈希稳定分配(同一篇永远同一个图标) */
export function getPostIcon(slug: string): SpriteName {
  const override = iconOverrides[slug];
  if (override) return override;

  let hash = 0;
  for (let index = 0; index < slug.length; index += 1) {
    hash = (hash * 31 + slug.charCodeAt(index)) >>> 0;
  }
  return postIcons[hash % postIcons.length];
}
