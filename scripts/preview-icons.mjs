// 像素图标预览:把 src/data/pixelSprites.ts 里的精灵铺成对照表,顺便校验字符画。
//
//   node scripts/preview-icons.mjs   → design-preview/pixel-icons.html + pixel-icons.png
//
// HTML 是自包含的(内联 SVG),双击就能看:浅色 / 暗色两套底,24 / 48 / 96 三档尺寸。
// PNG 是同一份数据的缩略图,方便贴进聊天窗口或文档里看整体。
// 校验按 pixelSprites.ts 顶部的画法约定来:24×24、字母合法、色块不挨着透明格(描边闭合)。

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  ICON_SIZE,
  pixelPalette,
  spritePaletteFixed,
  sprites24,
} from '../src/data/pixelSprites.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT_DIR = join(ROOT, 'design-preview');

const LIGHT = { bg: '#f7edd5', ink: '#2a2a2a', outline: '#1a1c2c' };
const DARK = { bg: '#0f0e17', ink: '#e8e6d8', outline: '#8996b2' };

const names = Object.keys(sprites24);

/** 字符画 → 行程合并后的矩形:[x, y, 宽, 字母] */
function runs(rows) {
  const out = [];
  rows.forEach((row, y) => {
    for (const match of row.matchAll(/([a-z])\1*/g)) {
      out.push([match.index, y, match[0].length, match[1]]);
    }
  });
  return out;
}

/** 一枚精灵的问题清单;空数组 = 没问题 */
function problems(name) {
  const rows = sprites24[name];
  const issues = [];
  if (rows.length !== ICON_SIZE)
    issues.push(`行数 ${rows.length},应为 ${ICON_SIZE}`);
  rows.forEach((row, y) => {
    if (row.length !== ICON_SIZE) {
      issues.push(`第 ${y} 行 ${row.length} 格,应为 ${ICON_SIZE}`);
      return;
    }
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      if (cell === '.') continue;
      if (!(cell in spritePaletteFixed)) {
        issues.push(`第 ${y} 行第 ${x} 格:未知字母 ${cell}`);
        continue;
      }
      if (cell === 'k') continue;
      const around = [
        [x - 1, y],
        [x + 1, y],
        [x, y - 1],
        [x, y + 1],
      ];
      for (const [nx, ny] of around) {
        if ((rows[ny]?.[nx] ?? '.') === '.') {
          issues.push(`第 ${y} 行第 ${x} 格(${cell})挨着透明格,描边没闭合`);
          break;
        }
      }
    }
  });
  return issues;
}

// ---------- HTML ----------

function svgMarkup(name) {
  const rects = runs(sprites24[name])
    .map(
      ([x, y, width, letter]) =>
        `<rect class="c-${letter}" x="${x}" y="${y}" width="${width}" height="1"/>`,
    )
    .join('');
  return `<svg viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

function html() {
  const classes = Object.entries(pixelPalette)
    .map(([letter, color]) => `.c-${letter}{fill:${color}}`)
    .join('');
  const panel = (label, theme) => `
    <section class="panel ${theme}">
      <h2>${label}</h2>
      <div class="strip s24">${names.map((name) => svgMarkup(name)).join('')}</div>
      <div class="strip s48">${names.map((name) => svgMarkup(name)).join('')}</div>
      <div class="grid">${names
        .map(
          (name) =>
            `<figure class="cell s96">${svgMarkup(name)}<figcaption>${name}</figcaption></figure>`,
        )
        .join('')}</div>
    </section>`;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>像素图标 · ${names.length} 枚</title>
<style>
  ${classes}
  * { box-sizing: border-box; }
  body { margin: 0; font: 13px/1.5 ui-monospace, Consolas, "Cascadia Mono", monospace; }
  .panel { padding: 24px 28px 32px; }
  .panel.light { background: ${LIGHT.bg}; color: ${LIGHT.ink}; --pixel-outline: ${LIGHT.outline}; }
  .panel.dark { background: ${DARK.bg}; color: ${DARK.ink}; --pixel-outline: ${DARK.outline}; }
  h2 { margin: 0 0 12px; font-size: 13px; font-weight: 700; letter-spacing: .08em; }
  .strip { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 16px 8px; }
  .cell { margin: 0; display: grid; justify-items: center; gap: 6px; }
  figcaption { font-size: 11px; opacity: .65; }
  svg { display: block; image-rendering: pixelated; }
  .s24 svg { width: 24px; height: 24px; }
  .s48 svg { width: 48px; height: 48px; }
  .s96 svg { width: 96px; height: 96px; }
</style>
</head>
<body>
${panel('浅色 · 24px(卡片上的实际尺寸)', 'light')}
${panel('暗色 · 24px(卡片上的实际尺寸)', 'dark')}
${panel('浅色 · 48px / 96px', 'light')}
${panel('暗色 · 48px / 96px', 'dark')}
</body>
</html>
`;
}

// ---------- PNG ----------

function contactSheet() {
  const cols = 8;
  const scale = 3;
  const cell = 84;
  const cellHeight = 92;
  const pad = 12;
  const rows = Math.ceil(names.length / cols);
  const width = cols * cell + pad * 2;
  const height = rows * cellHeight + pad * 2;
  const panel = (theme, offsetX) => {
    const body = names
      .map((name, index) => {
        const x = pad + (index % cols) * cell;
        const y = pad + Math.floor(index / cols) * cellHeight;
        const rects = runs(sprites24[name])
          .map(
            ([rx, ry, rw, letter]) =>
              `<rect x="${rx}" y="${ry}" width="${rw}" height="1" fill="${letter === 'k' ? theme.outline : spritePaletteFixed[letter]}"/>`,
          )
          .join('');
        return `<g transform="translate(${x + 6} ${y + 4}) scale(${scale})">${rects}</g><text x="${x + cell / 2}" y="${y + 88}" font-family="monospace" font-size="8" text-anchor="middle" fill="${theme.ink}">${name}</text>`;
      })
      .join('');
    return `<g transform="translate(${offsetX} 0)"><rect width="${width}" height="${height}" fill="${theme.bg}"/>${body}</g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height}" shape-rendering="crispEdges">${panel(LIGHT, 0)}${panel(DARK, width)}</svg>`;
}

// ---------- main ----------

let bad = 0;
for (const name of names) {
  const issues = problems(name);
  if (issues.length === 0) continue;
  bad += 1;
  console.error(`[preview-icons] ${name}`);
  for (const issue of issues.slice(0, 8)) console.error(`  - ${issue}`);
  if (issues.length > 8) console.error(`  - …… 另有 ${issues.length - 8} 处`);
}

await mkdir(OUT_DIR, { recursive: true });
await writeFile(join(OUT_DIR, 'pixel-icons.html'), html());
await sharp(Buffer.from(contactSheet()))
  .png({ compressionLevel: 9 })
  .toFile(join(OUT_DIR, 'pixel-icons.png'));

console.log(
  `[preview-icons] ${names.length} 枚 → design-preview/pixel-icons.html / .png${bad ? `;有 ${bad} 枚没过校验` : ''}`,
);
if (bad) process.exitCode = 1;
