import { type ChangeEvent, useEffect, useMemo, useState } from 'react';
import {
  buildUrlFromParts,
  computeHash,
  decodeBase64,
  decodeJwt,
  decodeUrl,
  encodeBase64,
  encodeUrl,
  escapeHtml,
  fromUnicodeEscape,
  type HashAlgorithm,
  type HashDigestResult,
  parseUrlParts,
  toUnicodeEscape,
  type UrlParamItem,
  unescapeHtml,
} from '../../tools/codec.ts';
import { CopyButton } from './ToolShared.tsx';

type CodecSubTab = 'url' | 'base64' | 'jwt' | 'hash' | 'escape';

const SAMPLE_URL =
  'https://example.com/api/posts?page=1&tag=前端&tag=Vite#comments';
const SAMPLE_JWT = `${encodeBase64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), true)}.${encodeBase64(
  JSON.stringify({
    sub: 'dev-1024',
    name: 'ViteBlog User',
    role: 'frontend',
    iat: 1764500000,
    exp: 1893456000,
  }),
  true,
)}.demo-signature`;

const HASH_ALGOS: HashAlgorithm[] = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];

export default function CodecToolPanel() {
  const [sub, setSub] = useState<CodecSubTab>('url');

  // URL 编解码 + 参数解析
  const [urlText, setUrlText] = useState(SAMPLE_URL);
  const [urlMode, setUrlMode] = useState<'component' | 'uri'>('component');
  const [urlCodecOutput, setUrlCodecOutput] = useState(() =>
    encodeUrl(SAMPLE_URL, 'component').ok ? encodeURIComponent(SAMPLE_URL) : '',
  );
  const [urlError, setUrlError] = useState<string | null>(null);
  const [paramsUrl, setParamsUrl] = useState(SAMPLE_URL);
  const [customParams, setCustomParams] = useState<UrlParamItem[] | null>(null);

  const parsedUrl = useMemo(() => parseUrlParts(paramsUrl), [paramsUrl]);
  const activeParams = customParams ?? (parsedUrl.ok ? parsedUrl.params : []);
  const rebuiltUrl = useMemo(() => {
    if (!parsedUrl.ok) return '';
    return buildUrlFromParts(parsedUrl, activeParams);
  }, [activeParams, parsedUrl]);

  // Base64
  const [b64Input, setB64Input] = useState('你好 ViteBlog 🚀');
  const [b64Output, setB64Output] = useState(() =>
    encodeBase64('你好 ViteBlog 🚀', false),
  );
  const [b64UrlSafe, setB64UrlSafe] = useState(false);
  const [b64Error, setB64Error] = useState<string | null>(null);
  const [fileDataUrl, setFileDataUrl] = useState('');
  const [fileMeta, setFileMeta] = useState('');

  // JWT
  const [jwtInput, setJwtInput] = useState(SAMPLE_JWT);
  const jwtDecoded = useMemo(() => decodeJwt(jwtInput), [jwtInput]);

  // Hash
  const [hashInput, setHashInput] = useState('hello viteblog');
  const [hashes, setHashes] = useState<Record<
    HashAlgorithm,
    HashDigestResult
  > | null>(null);
  const [hashError, setHashError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!globalThis.crypto?.subtle) {
      setHashError(
        '当前浏览器环境不支持 Web Crypto API（需 HTTPS 或 localhost）',
      );
      return;
    }
    Promise.all(
      HASH_ALGOS.map(
        async (algo) => [algo, await computeHash(algo, hashInput)] as const,
      ),
    )
      .then((entries) => {
        if (cancelled) return;
        setHashError(null);
        setHashes(
          Object.fromEntries(entries) as Record<
            HashAlgorithm,
            HashDigestResult
          >,
        );
      })
      .catch(() => {
        if (!cancelled) setHashError('哈希计算失败');
      });
    return () => {
      cancelled = true;
    };
  }, [hashInput]);

  // HTML / Unicode 转义
  const [escInput, setEscInput] = useState(
    '<div class="card">前端 & Vite</div>',
  );
  const [escOutput, setEscOutput] = useState(() =>
    escapeHtml('<div class="card">前端 & Vite</div>'),
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setB64Error('为避免浏览器卡顿，请选择 2 MB 以内的文件');
      return;
    }
    setB64Error(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFileDataUrl(reader.result);
        setFileMeta(`${file.name} · ${(file.size / 1024).toFixed(1)} KB`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="tools-panel">
      <div className="tools-subtabs" role="tablist" aria-label="编解码子工具">
        {(
          [
            ['url', 'URL 编解码 & 参数'],
            ['base64', 'Base64 / 文件'],
            ['jwt', 'JWT 解析'],
            ['hash', 'SHA 哈希'],
            ['escape', 'HTML / Unicode'],
          ] as [CodecSubTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={sub === id}
            className={`tools-subtab ${sub === id ? 'is-active' : ''}`}
            onClick={() => setSub(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {sub === 'url' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-btn-group">
              <button
                type="button"
                className={`tools-btn ${urlMode === 'component' ? 'is-active' : ''}`}
                onClick={() => setUrlMode('component')}
              >
                encodeURIComponent
              </button>
              <button
                type="button"
                className={`tools-btn ${urlMode === 'uri' ? 'is-active' : ''}`}
                onClick={() => setUrlMode('uri')}
              >
                encodeURI
              </button>
            </div>
            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  const res = encodeUrl(urlText, urlMode);
                  if (res.ok) {
                    setUrlError(null);
                    setUrlCodecOutput(res.output);
                  } else setUrlError(res.error);
                }}
              >
                编码 →
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  const res = decodeUrl(urlText, urlMode);
                  if (res.ok) {
                    setUrlError(null);
                    setUrlCodecOutput(res.output);
                  } else setUrlError(res.error);
                }}
              >
                解码 →
              </button>
            </div>
          </div>

          {urlError && (
            <div className="tools-alert tools-alert--error" role="alert">
              {urlError}
            </div>
          )}

          <div className="tools-split">
            <div className="tools-pane">
              <div className="tools-pane-head">
                <label htmlFor="url-codec-in" className="tools-pane-label">
                  输入文本 / 编码串
                </label>
              </div>
              <textarea
                id="url-codec-in"
                className="tools-textarea tools-textarea--sm tools-code"
                value={urlText}
                onChange={(e) => setUrlText(e.target.value)}
                spellCheck={false}
              />
            </div>
            <div className="tools-pane">
              <div className="tools-pane-head">
                <span className="tools-pane-label">结果</span>
                <div className="tools-pane-actions">
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => setUrlText(urlCodecOutput)}
                  >
                    回填
                  </button>
                  <CopyButton text={urlCodecOutput} />
                </div>
              </div>
              <textarea
                aria-label="URL 编解码结果"
                className="tools-textarea tools-textarea--sm tools-code"
                value={urlCodecOutput}
                readOnly
                spellCheck={false}
              />
            </div>
          </div>

          <section className="tools-card">
            <div className="tools-card-head">
              <h3 className="tools-card-title">URL 查询参数拆解与编辑</h3>
              <CopyButton text={rebuiltUrl} label="复制重组 URL" />
            </div>
            <input
              type="text"
              className="tools-input tools-code"
              aria-label="待拆解的完整 URL"
              value={paramsUrl}
              onChange={(e) => {
                setParamsUrl(e.target.value);
                setCustomParams(null);
              }}
              placeholder="输入完整 URL 或 ?key=value…"
            />
            {!parsedUrl.ok ? (
              <p className="tools-alert tools-alert--error">
                {parsedUrl.error}
              </p>
            ) : (
              <>
                <div className="tools-kv-grid">
                  {parsedUrl.origin && (
                    <div className="tools-kv">
                      <span>Origin</span>
                      <code>{parsedUrl.origin}</code>
                    </div>
                  )}
                  {parsedUrl.pathname && (
                    <div className="tools-kv">
                      <span>Path</span>
                      <code>{parsedUrl.pathname}</code>
                    </div>
                  )}
                  {parsedUrl.hash && (
                    <div className="tools-kv">
                      <span>Hash</span>
                      <code>{parsedUrl.hash}</code>
                    </div>
                  )}
                </div>

                <div className="tools-param-list">
                  {activeParams.map((item) => (
                    <div key={item.id} className="tools-param-row">
                      <input
                        type="text"
                        className="tools-input tools-code"
                        aria-label="参数名"
                        value={item.key}
                        placeholder="key"
                        onChange={(e) => {
                          const next = activeParams.map((p) =>
                            p.id === item.id
                              ? { ...p, key: e.target.value }
                              : p,
                          );
                          setCustomParams(next);
                        }}
                      />
                      <input
                        type="text"
                        className="tools-input tools-code"
                        aria-label="参数值"
                        value={item.value}
                        placeholder="value"
                        onChange={(e) => {
                          const next = activeParams.map((p) =>
                            p.id === item.id
                              ? { ...p, value: e.target.value }
                              : p,
                          );
                          setCustomParams(next);
                        }}
                      />
                      <button
                        type="button"
                        className="tools-btn"
                        aria-label="删除参数"
                        onClick={() =>
                          setCustomParams(
                            activeParams.filter((p) => p.id !== item.id),
                          )
                        }
                      >
                        删除
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() =>
                      setCustomParams([
                        ...activeParams,
                        { id: `p-${Date.now()}`, key: '', value: '' },
                      ])
                    }
                  >
                    + 添加参数
                  </button>
                </div>

                <div className="tools-output-line">
                  <code className="tools-code">{rebuiltUrl}</code>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {sub === 'base64' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <label className="tools-check">
              <input
                type="checkbox"
                checked={b64UrlSafe}
                onChange={(e) => setB64UrlSafe(e.target.checked)}
              />
              <span>URL-Safe (- / _ 且省略 =)</span>
            </label>
            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  setB64Error(null);
                  setB64Output(encodeBase64(b64Input, b64UrlSafe));
                }}
              >
                编码为 Base64 →
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => {
                  const res = decodeBase64(b64Input, b64UrlSafe);
                  if (res.ok) {
                    setB64Error(null);
                    setB64Output(res.output);
                  } else setB64Error(res.error);
                }}
              >
                Base64 解码 →
              </button>
            </div>
          </div>

          {b64Error && (
            <div className="tools-alert tools-alert--error" role="alert">
              {b64Error}
            </div>
          )}

          <div className="tools-split">
            <div className="tools-pane">
              <div className="tools-pane-head">
                <label htmlFor="b64-in" className="tools-pane-label">
                  输入
                </label>
              </div>
              <textarea
                id="b64-in"
                className="tools-textarea tools-textarea--sm tools-code"
                value={b64Input}
                onChange={(e) => setB64Input(e.target.value)}
                spellCheck={false}
              />
            </div>
            <div className="tools-pane">
              <div className="tools-pane-head">
                <span className="tools-pane-label">输出</span>
                <div className="tools-pane-actions">
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => setB64Input(b64Output)}
                  >
                    交换
                  </button>
                  <CopyButton text={b64Output} />
                </div>
              </div>
              <textarea
                aria-label="Base64 结果"
                className="tools-textarea tools-textarea--sm tools-code"
                value={b64Output}
                readOnly
                spellCheck={false}
              />
            </div>
          </div>

          <section className="tools-card">
            <div className="tools-card-head">
              <h3 className="tools-card-title">
                本地图片 / 文件转 Base64 DataURL
              </h3>
              <CopyButton text={fileDataUrl} label="复制 DataURL" />
            </div>
            <div className="tools-file-row">
              <input
                type="file"
                className="tools-file-input"
                aria-label="选择本地文件转换为 Base64"
                onChange={handleFileChange}
              />
              {fileMeta && <span className="tools-muted">{fileMeta}</span>}
            </div>
            {fileDataUrl && (
              <div className="tools-file-result">
                {fileDataUrl.startsWith('data:image/') && (
                  <img
                    className="tools-file-preview"
                    src={fileDataUrl}
                    alt="文件预览"
                  />
                )}
                <textarea
                  aria-label="文件 Base64 DataURL"
                  className="tools-textarea tools-textarea--xs tools-code"
                  value={fileDataUrl}
                  readOnly
                />
              </div>
            )}
          </section>
        </div>
      )}

      {sub === 'jwt' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <span className="tools-muted">
              仅在浏览器本地解码 Header / Payload，不校验签名、不上传网络
            </span>
            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => setJwtInput(SAMPLE_JWT)}
              >
                示例 JWT
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => setJwtInput('')}
              >
                清空
              </button>
            </div>
          </div>

          <textarea
            className="tools-textarea tools-textarea--xs tools-code"
            aria-label="JWT Token 输入"
            value={jwtInput}
            onChange={(e) => setJwtInput(e.target.value)}
            placeholder="粘贴 eyJ... 开头的 JWT（支持带 Bearer 前缀）"
            spellCheck={false}
          />

          {!jwtDecoded.ok ? (
            <div className="tools-alert tools-alert--error" role="alert">
              {jwtDecoded.error}
            </div>
          ) : (
            <>
              <div className="tools-stats-bar">
                <span>算法：{String(jwtDecoded.header.alg ?? '未知')}</span>
                {jwtDecoded.issuedAt && (
                  <span>签发(iat)：{jwtDecoded.issuedAt}</span>
                )}
                {jwtDecoded.expiresAt && (
                  <span>过期(exp)：{jwtDecoded.expiresAt}</span>
                )}
                {jwtDecoded.expired !== null && (
                  <span
                    className={`tools-badge ${
                      jwtDecoded.expired ? 'is-fail' : 'is-pass'
                    }`}
                  >
                    {jwtDecoded.expired ? '已过期' : '有效期内'}
                  </span>
                )}
              </div>

              <div className="tools-split">
                <div className="tools-pane">
                  <div className="tools-pane-head">
                    <span className="tools-pane-label">Header</span>
                    <CopyButton text={jwtDecoded.headerJson} />
                  </div>
                  <pre className="tools-pre tools-code">
                    {jwtDecoded.headerJson}
                  </pre>
                </div>
                <div className="tools-pane">
                  <div className="tools-pane-head">
                    <span className="tools-pane-label">Payload</span>
                    <CopyButton text={jwtDecoded.payloadJson} />
                  </div>
                  <pre className="tools-pre tools-code">
                    {jwtDecoded.payloadJson}
                  </pre>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {sub === 'hash' && (
        <div className="tools-stack">
          <div className="tools-pane">
            <div className="tools-pane-head">
              <label htmlFor="hash-input" className="tools-pane-label">
                待摘要文本（UTF-8）
              </label>
              <span className="tools-pane-meta">{hashInput.length} 字符</span>
            </div>
            <textarea
              id="hash-input"
              className="tools-textarea tools-textarea--xs tools-code"
              value={hashInput}
              onChange={(e) => setHashInput(e.target.value)}
              spellCheck={false}
            />
          </div>

          {hashError && (
            <div className="tools-alert tools-alert--error" role="alert">
              {hashError}
            </div>
          )}

          {hashes && (
            <div className="tools-hash-list">
              {HASH_ALGOS.map((algo) => {
                const item = hashes[algo];
                return (
                  <div key={algo} className="tools-card tools-hash-card">
                    <div className="tools-card-head">
                      <strong className="tools-card-title">{algo}</strong>
                      <div className="tools-pane-actions">
                        <CopyButton text={item.hex} label="复制 Hex" />
                        <CopyButton text={item.base64} label="复制 Base64" />
                      </div>
                    </div>
                    <code className="tools-hash-value tools-code">
                      {item.hex}
                    </code>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {sub === 'escape' && (
        <div className="tools-stack">
          <div className="tools-toolbar">
            <div className="tools-controls">
              <button
                type="button"
                className="tools-btn"
                onClick={() => setEscOutput(escapeHtml(escInput))}
              >
                HTML 转义
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => setEscOutput(unescapeHtml(escInput))}
              >
                HTML 反转义
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => setEscOutput(toUnicodeEscape(escInput, true))}
              >
                转 \uXXXX
              </button>
              <button
                type="button"
                className="tools-btn"
                onClick={() => setEscOutput(fromUnicodeEscape(escInput))}
              >
                \uXXXX 还原
              </button>
            </div>
          </div>

          <div className="tools-split">
            <div className="tools-pane">
              <div className="tools-pane-head">
                <label htmlFor="escape-in" className="tools-pane-label">
                  输入
                </label>
              </div>
              <textarea
                id="escape-in"
                className="tools-textarea tools-textarea--sm tools-code"
                value={escInput}
                onChange={(e) => setEscInput(e.target.value)}
                spellCheck={false}
              />
            </div>
            <div className="tools-pane">
              <div className="tools-pane-head">
                <span className="tools-pane-label">输出</span>
                <div className="tools-pane-actions">
                  <button
                    type="button"
                    className="tools-btn"
                    onClick={() => setEscInput(escOutput)}
                  >
                    交换
                  </button>
                  <CopyButton text={escOutput} />
                </div>
              </div>
              <textarea
                aria-label="转义输出结果"
                className="tools-textarea tools-textarea--sm tools-code"
                value={escOutput}
                readOnly
                spellCheck={false}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
