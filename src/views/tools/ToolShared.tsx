import { useEffect, useRef, useState } from 'react';

export type ToolId =
  | 'json'
  | 'codec'
  | 'color'
  | 'css'
  | 'regex'
  | 'time'
  | 'text'
  | 'gen';

export interface ToolMeta {
  id: ToolId;
  name: string;
  subtitle: string;
  tag: string;
}

export const TOOL_LIST: ToolMeta[] = [
  {
    id: 'json',
    name: 'JSON / TS',
    subtitle: '格式化、压缩与类型推导',
    tag: '数据',
  },
  {
    id: 'codec',
    name: '编解码 & 哈希',
    subtitle: 'URL、Base64、JWT、SHA',
    tag: '编码',
  },
  {
    id: 'color',
    name: '色彩与对比度',
    subtitle: 'HEX/RGB/OKLCH · WCAG',
    tag: '视觉',
  },
  {
    id: 'css',
    name: 'CSS 生成器',
    subtitle: 'Flex、阴影、渐变、Clamp',
    tag: '样式',
  },
  {
    id: 'regex',
    name: '正则测试',
    subtitle: '高亮匹配、分组与常用库',
    tag: '匹配',
  },
  {
    id: 'time',
    name: '时间戳 & Cron',
    subtitle: 'Unix 互转与触发预测',
    tag: '时间',
  },
  {
    id: 'text',
    name: 'Diff & 命名',
    subtitle: '行级对比、驼峰与行处理',
    tag: '文本',
  },
  {
    id: 'gen',
    name: '二维码 & Mock',
    subtitle: 'QR 导出、UUID 与占位文',
    tag: '生成',
  },
];

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 降级到 textarea 复制
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({
  text,
  label = '复制',
  className = '',
  disabled = false,
}: {
  text: string;
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const onCopy = async () => {
    if (disabled || !text) return;
    const ok = await copyToClipboard(text);
    setState(ok ? 'done' : 'failed');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setState('idle'), 1500);
  };

  return (
    <button
      type="button"
      className={`tools-btn tools-copy-btn ${className}`.trim()}
      data-state={state === 'idle' ? undefined : state}
      disabled={disabled || !text}
      onClick={onCopy}
    >
      {state === 'done' ? '已复制' : state === 'failed' ? '复制失败' : label}
    </button>
  );
}

export function ToolIcon({ id }: { id: ToolId }) {
  switch (id) {
    case 'json':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 4c-1.8 0-2.5.8-2.5 2.4v2c0 1-.6 1.6-1.5 1.6.9 0 1.5.6 1.5 1.6v2c0 1.6.7 2.4 2.5 2.4" />
          <path d="M13 4c1.8 0 2.5.8 2.5 2.4v2c0 1 .6 1.6 1.5 1.6-.9 0-1.5.6-1.5 1.6v2c0 1.6-.7 2.4-2.5 2.4" />
        </svg>
      );
    case 'codec':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 6 3 10l4 4" />
          <path d="M13 6l4 4-4 4" />
          <path d="M11 4.5 9 15.5" />
        </svg>
      );
    case 'color':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="7" />
          <circle cx="10" cy="7" r="1.4" fill="currentColor" stroke="none" />
          <circle
            cx="7.2"
            cy="11.5"
            r="1.4"
            fill="currentColor"
            stroke="none"
          />
          <circle
            cx="12.8"
            cy="11.5"
            r="1.4"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );
    case 'css':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="6" height="6" rx="1" />
          <rect x="11" y="3" width="6" height="6" rx="1" />
          <rect x="3" y="11" width="14" height="6" rx="1" />
        </svg>
      );
    case 'regex':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 3v6M7.4 4.5l5.2 3M12.6 4.5l-5.2 3" />
          <circle cx="5.5" cy="14" r="1.8" />
          <path d="M10.5 15.5h6" />
        </svg>
      );
    case 'time':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="M10 6v4.2l2.8 1.8" />
        </svg>
      );
    case 'text':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 5h12M4 9.5h8M4 14h10" />
          <path d="M15 11.5v5M12.5 14h5" />
        </svg>
      );
    case 'gen':
      return (
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="5" height="5" />
          <rect x="12" y="3" width="5" height="5" />
          <rect x="3" y="12" width="5" height="5" />
          <path d="M12 12h2v2h-2zM15 15h2v2h-2zM12 16h2M16 12h1" />
        </svg>
      );
  }
}
