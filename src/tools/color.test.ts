import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateWcag,
  generateColorScale,
  parseColor,
  rgbaToHex,
  rgbaToHslString,
  rgbaToOklch,
  rgbaToRgbString,
} from './color.ts';

test('parseColor 支持 HEX / RGB / RGBA / HSL 多种语法', () => {
  assert.deepEqual(parseColor('#f80'), { r: 255, g: 136, b: 0, a: 1 });
  assert.deepEqual(parseColor('#1a1c2c80'), {
    r: 26,
    g: 28,
    b: 44,
    a: 128 / 255,
  });
  assert.deepEqual(parseColor('rgb(255 0 128 / 50%)'), {
    r: 255,
    g: 0,
    b: 128,
    a: 0.5,
  });
  assert.deepEqual(parseColor('hsl(120, 100%, 50%)'), {
    r: 0,
    g: 255,
    b: 0,
    a: 1,
  });
  assert.equal(parseColor('not-a-color'), null);
});

test('色彩格式输出与 OKLCH 转换准确', () => {
  const red = { r: 255, g: 0, b: 0, a: 1 };
  assert.equal(rgbaToHex(red), '#ff0000');
  assert.equal(rgbaToRgbString(red), 'rgb(255, 0, 0)');
  assert.equal(rgbaToHslString(red), 'hsl(0, 100%, 50%)');
  const oklch = rgbaToOklch(red);
  assert.ok(Math.abs(oklch.l - 62.8) < 0.2);
  assert.ok(Math.abs(oklch.c - 0.258) < 0.005);
  assert.ok(Math.abs(oklch.h - 29.2) < 0.3);
});

test('WCAG 2.1 对比度与色阶生成', () => {
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const grade = evaluateWcag(black, white);
  assert.equal(grade.ratio, 21);
  assert.equal(grade.aaNormal, true);
  assert.equal(grade.aaaNormal, true);

  const scale = generateColorScale({ r: 47, g: 107, b: 255, a: 1 });
  assert.equal(scale.length, 11);
  assert.equal(scale[0].step, 50);
  assert.equal(scale.at(-1)?.step, 950);
});
