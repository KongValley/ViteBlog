import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePageMeta } from '../data/pageMeta';
import './Tools.css';
import CodecToolPanel from './tools/CodecToolPanel';
import ColorToolPanel from './tools/ColorToolPanel';
import CssToolPanel from './tools/CssToolPanel';
import GenToolPanel from './tools/GenToolPanel';
import JsonToolPanel from './tools/JsonToolPanel';
import RegexToolPanel from './tools/RegexToolPanel';
import TextToolPanel from './tools/TextToolPanel';
import TimeToolPanel from './tools/TimeToolPanel';
import { TOOL_LIST, ToolIcon, type ToolId } from './tools/ToolShared';

function isToolId(raw: string | null): raw is ToolId {
  return raw !== null && TOOL_LIST.some((tool) => tool.id === raw);
}

export default function Tools() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTool = searchParams.get('tool');
  const activeId: ToolId = isToolId(rawTool) ? rawTool : 'json';

  const activeMeta = useMemo(
    () => TOOL_LIST.find((tool) => tool.id === activeId) ?? TOOL_LIST[0],
    [activeId],
  );

  usePageMeta({
    title: '前端工具箱',
    description:
      '面向前端开发的纯本地实用工具箱：JSON/TS 转换、编解码与 JWT、色彩与 WCAG 对比度、CSS 沙盒与 Clamp、正则调试、时间戳与 Cron、文本 Diff 与命名转换、二维码与 UUID 生成。',
    path: '/tools',
  });

  const selectTool = (id: ToolId) => {
    setSearchParams({ tool: id });
  };

  return (
    <section className="tools-page">
      <header className="tools-head">
        <h1 className="tools-title">前端工具箱</h1>
        <p className="tools-sub">
          纯浏览器本地计算，零上传 · 共{' '}
          <b className="tools-count">{TOOL_LIST.length}</b> 类高频前端工具
        </p>
      </header>

      <nav className="tools-nav" aria-label="选择前端开发工具">
        {TOOL_LIST.map((tool) => {
          const active = tool.id === activeId;
          return (
            <button
              key={tool.id}
              type="button"
              className={`tools-tab ${active ? 'is-active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => selectTool(tool.id)}
            >
              <span className="tools-tab-icon">
                <ToolIcon id={tool.id} />
              </span>
              <span className="tools-tab-body">
                <span className="tools-tab-name">{tool.name}</span>
                <span className="tools-tab-desc">{tool.subtitle}</span>
              </span>
              <span className="tools-tab-tag">{tool.tag}</span>
            </button>
          );
        })}
      </nav>

      <div className="tools-workbench">
        <div className="tools-workbench-head">
          <div className="tools-workbench-title-row">
            <ToolIcon id={activeMeta.id} />
            <h2 className="tools-workbench-title">{activeMeta.name}</h2>
          </div>
          <p className="tools-workbench-desc">{activeMeta.subtitle}</p>
        </div>

        {activeId === 'json' && <JsonToolPanel />}
        {activeId === 'codec' && <CodecToolPanel />}
        {activeId === 'color' && <ColorToolPanel />}
        {activeId === 'css' && <CssToolPanel />}
        {activeId === 'regex' && <RegexToolPanel />}
        {activeId === 'time' && <TimeToolPanel />}
        {activeId === 'text' && <TextToolPanel />}
        {activeId === 'gen' && <GenToolPanel />}
      </div>
    </section>
  );
}
