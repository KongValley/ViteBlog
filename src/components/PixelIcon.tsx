import {
  ICON_SIZE,
  pixelPalette,
  type SpriteName,
  sprites24,
} from '../data/pixelSprites';

export type PixelIconName = SpriteName;

type PixelIconProps = {
  name: PixelIconName;
};

export function PixelIcon({ name }: PixelIconProps) {
  const sprite = sprites24[name];

  return (
    <svg
      viewBox={`0 0 ${ICON_SIZE} ${ICON_SIZE}`}
      fill="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {sprite.flatMap((row, y) =>
        Array.from(row.matchAll(/([a-z])\1*/g), (match) => (
          <rect
            // biome-ignore lint/suspicious/noArrayIndexKey: 精灵像素是纯静态内容,按坐标生成 key 稳定且永不重排
            key={`${match.index}-${y}`}
            x={match.index}
            y={y}
            width={match[0].length}
            height={1}
            fill={pixelPalette[match[1]]}
          />
        )),
      )}
    </svg>
  );
}
