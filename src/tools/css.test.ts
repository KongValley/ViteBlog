import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildClampCss,
  buildFlexCss,
  buildGradientCss,
  buildShadowCss,
  convertCssUnits,
} from './css.ts';

test('buildFlexCss 省略默认值并生成规范 CSS', () => {
  const css = buildFlexCss({
    direction: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    wrap: 'nowrap',
    gap: 16,
  });
  assert.equal(
    css,
    [
      '.flex-box {',
      '  display: flex;',
      '  justify-content: space-between;',
      '  align-items: center;',
      '  gap: 16px;',
      '}',
    ].join('\n'),
  );
});

test('buildShadowCss 与 buildGradientCss 正确格式化多层阴影与渐变', () => {
  const shadow = buildShadowCss([
    {
      id: '1',
      inset: false,
      x: 0,
      y: 8,
      blur: 24,
      spread: -4,
      color: '#1a1c2c',
      opacity: 0.25,
    },
  ]);
  assert.match(
    shadow,
    /box-shadow: 0px 8px 24px -4px rgba\(26, 28, 44, 0\.25\);/,
  );

  const grad = buildGradientCss({
    type: 'linear',
    angle: 135,
    stops: [
      { id: '2', color: '#ff5c5c', position: 100 },
      { id: '1', color: '#2f6bff', position: 0 },
    ],
  });
  assert.match(grad, /linear-gradient\(135deg, #2f6bff 0%, #ff5c5c 100%\)/);
});

test('convertCssUnits 与 buildClampCss 正确计算 rem / vw / clamp', () => {
  const units = convertCssUnits(24, 16, 1440);
  assert.equal(units.rem, '1.5rem');
  assert.equal(units.pt, '18pt');

  const clamp = buildClampCss(16, 32, 375, 1175, 16, 775);
  assert.equal(clamp.ok, true);
  if (!clamp.ok) return;
  assert.equal(clamp.minRem, 1);
  assert.equal(clamp.maxRem, 2);
  assert.equal(clamp.slopeVw, 2);
  assert.equal(clamp.samplePx, 24);
  assert.equal(clamp.css, 'clamp(1rem, 0.5313rem + 2vw, 2rem)');
});
