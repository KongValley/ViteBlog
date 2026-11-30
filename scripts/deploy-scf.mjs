// 自动上传 scf-blog.zip 到腾讯云 COS 并触发云函数(SCF)更新代码:
//   node scripts/deploy-scf.mjs [--skip-if-unconfigured]
//
// 所需环境变量(可在 GitHub Actions Secrets / Variables 或本机环境变量中配置):
//   TENCENT_SECRET_ID   腾讯云 API SecretId
//   TENCENT_SECRET_KEY  腾讯云 API SecretKey
//   SCF_REGION          云函数所在地域,例如 ap-guangzhou
//   SCF_FUNCTION_NAME   云函数名称
//   COS_BUCKET          COS 存储桶全名(带 APPID),例如 my-blog-1250000000
//
// 可选环境变量:
//   SCF_NAMESPACE       命名空间,默认 default
//   COS_REGION          COS 地域,默认与 SCF_REGION 相同
//   COS_OBJECT_KEY      上传到 COS 的对象路径,默认 viteblog/scf-blog.zip
//   SCF_ZIP_PATH        本地压缩包路径,默认 scf-blog.zip
//   SCF_PUBLISH         是否发布新版本(TRUE/FALSE),默认 FALSE

import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCF_API_HOST = 'scf.tencentcloudapi.com';
const SCF_API_VERSION = '2018-04-16';
const DEFAULT_COS_TIMEOUT_MS = 90_000;
const DEFAULT_COS_PART_TIMEOUT_MS = 60_000;
const DEFAULT_COS_PART_SIZE_BYTES = 2 * 1024 * 1024;
const DEFAULT_COS_CONCURRENCY = 2;
const DEFAULT_API_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_ATTEMPTS = 3;

const REQUIRED_KEYS = [
  'TENCENT_SECRET_ID',
  'TENCENT_SECRET_KEY',
  'SCF_REGION',
  'SCF_FUNCTION_NAME',
  'COS_BUCKET',
];

function camSafeUrlEncode(value) {
  return encodeURIComponent(value)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A');
}

function sha1Hex(input) {
  return createHash('sha1').update(input, 'utf8').digest('hex');
}

function sha256Hex(input) {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function hmacSha1Hex(key, message) {
  return createHmac('sha1', key).update(message, 'utf8').digest('hex');
}

function hmacSha256(key, message) {
  return createHmac('sha256', key).update(message, 'utf8').digest();
}

export function stripBucketAppId(bucket) {
  return bucket.replace(/-\d+$/, '');
}

export function normalizeObjectKey(rawKey) {
  return (rawKey || 'viteblog/scf-blog.zip').replace(/^\/+/, '');
}

export function normalizeConfig(env = process.env) {
  const present = REQUIRED_KEYS.filter((key) => Boolean(env[key]?.trim()));
  const missing = REQUIRED_KEYS.filter((key) => !env[key]?.trim());

  if (present.length === 0) {
    return { configured: false, missing };
  }
  if (missing.length > 0) {
    throw new Error(
      `腾讯云自动部署配置不完整,缺少环境变量: ${missing.join(', ')}`,
    );
  }

  const scfRegion = env.SCF_REGION.trim();
  const cosBucket = env.COS_BUCKET.trim();
  const cosRegion = env.COS_REGION?.trim() || scfRegion;
  const objectKey = normalizeObjectKey(env.COS_OBJECT_KEY?.trim());
  const zipPath = resolve(ROOT, env.SCF_ZIP_PATH?.trim() || 'scf-blog.zip');

  return {
    configured: true,
    secretId: env.TENCENT_SECRET_ID.trim(),
    secretKey: env.TENCENT_SECRET_KEY.trim(),
    scfRegion,
    functionName: env.SCF_FUNCTION_NAME.trim(),
    namespace: env.SCF_NAMESPACE?.trim() || 'default',
    cosBucket,
    cosBucketName: stripBucketAppId(cosBucket),
    cosRegion,
    objectKey,
    zipPath,
    publish:
      env.SCF_PUBLISH?.trim().toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE',
  };
}

/** 生成腾讯云 COS XML V5 请求签名 */
export function signCosRequest({
  secretId,
  secretKey,
  method = 'PUT',
  host,
  pathname,
  queryParams = {},
  nowSeconds = Math.floor(Date.now() / 1000),
  ttlSeconds = 900,
}) {
  const keyTime = `${nowSeconds};${nowSeconds + ttlSeconds}`;
  const signKey = hmacSha1Hex(secretKey, keyTime);
  const normalizedMethod = method.toLowerCase();
  const normalizedPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const paramEntries = Object.entries(queryParams)
    .map(([key, value]) => [
      camSafeUrlEncode(key.toLowerCase()),
      camSafeUrlEncode(
        value === undefined || value === null ? '' : String(value),
      ),
    ])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const urlParamList = paramEntries.map(([key]) => key).join(';');
  const httpParams = paramEntries
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  const httpHeaders = `host=${camSafeUrlEncode(host)}`;
  const httpString = `${normalizedMethod}\n${normalizedPath}\n${httpParams}\n${httpHeaders}\n`;
  const stringToSign = `sha1\n${keyTime}\n${sha1Hex(httpString)}\n`;
  const signature = hmacSha1Hex(signKey, stringToSign);

  return [
    'q-sign-algorithm=sha1',
    `q-ak=${secretId}`,
    `q-sign-time=${keyTime}`,
    `q-key-time=${keyTime}`,
    'q-header-list=host',
    `q-url-param-list=${urlParamList}`,
    `q-signature=${signature}`,
  ].join('&');
}

/** 生成腾讯云 API 3.0 TC3-HMAC-SHA256 请求头 */
export function signTc3Request({
  secretId,
  secretKey,
  service = 'scf',
  host = SCF_API_HOST,
  region,
  action,
  version = SCF_API_VERSION,
  payload,
  timestamp = Math.floor(Date.now() / 1000),
}) {
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const body = JSON.stringify(payload);
  const canonicalHeaders = [
    'content-type:application/json; charset=utf-8',
    `host:${host}`,
    `x-tc-action:${action.toLowerCase()}`,
    '',
  ].join('\n');
  const signedHeaders = 'content-type;host;x-tc-action';
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    signedHeaders,
    sha256Hex(body),
  ].join('\n');

  const algorithm = 'TC3-HMAC-SHA256';
  const credentialScope = `${date}/${service}/tc3_request`;
  const stringToSign = [
    algorithm,
    String(timestamp),
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`TC3${secretKey}`, date);
  const kService = hmacSha256(kDate, service);
  const kSigning = hmacSha256(kService, 'tc3_request');
  const signature = createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  return {
    body,
    headers: {
      Authorization: `${algorithm} Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      'Content-Type': 'application/json; charset=utf-8',
      Host: host,
      'X-TC-Action': action,
      'X-TC-Timestamp': String(timestamp),
      'X-TC-Version': version,
      'X-TC-Region': region,
    },
  };
}

function sleep(ms) {
  return new Promise((resolveTimer) => setTimeout(resolveTimer, ms));
}

function isRetryableHttpStatus(status) {
  return status === 408 || status === 429 || status >= 500;
}

function formatNetworkError(error) {
  if (!(error instanceof Error)) {
    return new Error(String(error));
  }
  const cause = error.cause;
  const detail = cause?.code || cause?.message;
  if (detail && !error.message.includes(detail)) {
    const wrapped = new Error(`${error.message} (${detail})`, { cause });
    wrapped.code = error.code || cause?.code;
    return wrapped;
  }
  return error;
}

/** 带超时的 fetch 封装:超时或底层断链时标为可重试错误,并立即中止底层请求 */
async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController();
  return await new Promise((resolvePromise, rejectPromise) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error(`请求超时 (>${Math.round(timeoutMs / 1000)}s)`);
      err.code = 'ETIMEDOUT';
      err.retryable = true;
      controller.abort(err);
      rejectPromise(err);
    }, timeoutMs);

    Promise.resolve()
      .then(() => fetchImpl(url, { ...options, signal: controller.signal }))
      .then(
        (response) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolvePromise(response);
        },
        (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const formatted = formatNetworkError(error);
          if (formatted.retryable === undefined) {
            formatted.retryable =
              formatted instanceof TypeError ||
              formatted.name === 'AbortError' ||
              Boolean(formatted.cause);
          }
          rejectPromise(formatted);
        },
      );
  });
}

async function withRetry(fn, { maxAttempts, retryDelayMs, onRetry }) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (!error?.retryable || attempt >= maxAttempts) {
        throw error;
      }
      const delayMs = retryDelayMs * 2 ** (attempt - 1);
      onRetry?.(attempt, maxAttempts, error, delayMs);
      if (delayMs > 0) {
        await sleep(delayMs);
      }
    }
  }
  throw lastError;
}

async function callScfApi(
  config,
  action,
  payload,
  fetchImpl,
  {
    timeoutMs = DEFAULT_API_TIMEOUT_MS,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    retryDelayMs = 3000,
  } = {},
) {
  return await withRetry(
    async () => {
      const signed = signTc3Request({
        secretId: config.secretId,
        secretKey: config.secretKey,
        region: config.scfRegion,
        action,
        payload,
      });
      const response = await fetchWithTimeout(
        fetchImpl,
        `https://${SCF_API_HOST}`,
        {
          method: 'POST',
          headers: signed.headers,
          body: signed.body,
        },
        timeoutMs,
      );
      const data = await response.json();
      if (!response.ok || data?.Response?.Error) {
        const err = data?.Response?.Error;
        const error = new Error(
          err
            ? `SCF ${action} 失败 [${err.Code}]: ${err.Message}`
            : `SCF ${action} HTTP ${response.status}`,
        );
        error.code = err?.Code;
        error.retryable = !err && isRetryableHttpStatus(response.status);
        throw error;
      }
      return data.Response;
    },
    {
      maxAttempts,
      retryDelayMs,
      onRetry: (attempt, total, error, delayMs) => {
        console.warn(
          `[deploy-scf] SCF ${action} 第 ${attempt}/${total} 次失败 (${error.message}),${Math.round(delayMs / 1000)}s 后重试...`,
        );
      },
    },
  );
}

function buildCosQueryString(queryParams) {
  const entries = Object.entries(queryParams);
  if (entries.length === 0) return '';
  return `?${entries
    .map(([key, value]) =>
      value === '' || value === undefined || value === null
        ? camSafeUrlEncode(key)
        : `${camSafeUrlEncode(key)}=${camSafeUrlEncode(String(value))}`,
    )
    .join('&')}`;
}

async function cosRequest(
  config,
  {
    method,
    queryParams = {},
    headers = {},
    body,
    label,
    timeoutMs,
    maxAttempts,
    retryDelayMs,
  },
  fetchImpl,
) {
  const host = `${config.cosBucket}.cos.${config.cosRegion}.myqcloud.com`;
  const encodedPath = config.objectKey
    .split('/')
    .map(camSafeUrlEncode)
    .join('/');
  const pathname = `/${config.objectKey}`;
  const queryString = buildCosQueryString(queryParams);
  const url = `https://${host}/${encodedPath}${queryString}`;

  return await withRetry(
    async () => {
      // 每次重试都重签 COS 请求头,避免长时间退避后签名窗口过期
      const authorization = signCosRequest({
        secretId: config.secretId,
        secretKey: config.secretKey,
        method,
        host,
        pathname,
        queryParams,
      });

      const response = await fetchWithTimeout(
        fetchImpl,
        url,
        {
          method,
          headers: {
            Host: host,
            Authorization: authorization,
            ...headers,
          },
          body,
        },
        timeoutMs,
      );

      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        const error = new Error(
          `${label} 失败 (HTTP ${response.status}): ${detail || response.statusText}`,
        );
        error.status = response.status;
        error.retryable = isRetryableHttpStatus(response.status);
        throw error;
      }

      return response;
    },
    {
      maxAttempts,
      retryDelayMs,
      onRetry: (attempt, total, error, delayMs) => {
        console.warn(
          `[deploy-scf] ${label} 第 ${attempt}/${total} 次失败 (${error.message}),${Math.round(delayMs / 1000)}s 后重试...`,
        );
      },
    },
  );
}

async function uploadSingleToCos(config, zipBuffer, fetchImpl, options) {
  await cosRequest(
    config,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/zip',
        'Content-Length': String(zipBuffer.length),
      },
      body: zipBuffer,
      label: '上传 COS',
      ...options,
    },
    fetchImpl,
  );
}

async function uploadMultipartToCos(
  config,
  zipBuffer,
  fetchImpl,
  {
    partSizeBytes,
    partTimeoutMs,
    concurrency,
    maxAttempts,
    retryDelayMs,
    singleTimeoutMs,
  },
) {
  let initResponse;
  try {
    initResponse = await cosRequest(
      config,
      {
        method: 'POST',
        queryParams: { uploads: '' },
        label: '初始化 COS 分片上传',
        timeoutMs: Math.min(partTimeoutMs, 30_000),
        maxAttempts,
        retryDelayMs,
      },
      fetchImpl,
    );
  } catch (error) {
    // 仅授予 cos:PutObject 而未授予分片上传权限的子账号回退到单次 PUT
    if (error.status === 403) {
      console.warn(
        '[deploy-scf] COS 分片上传无权限(403),回退为单次 PUT 上传...',
      );
      await uploadSingleToCos(config, zipBuffer, fetchImpl, {
        timeoutMs: singleTimeoutMs,
        maxAttempts,
        retryDelayMs,
      });
      return;
    }
    throw error;
  }

  const initXml = await initResponse.text();
  const uploadId = initXml.match(/<UploadId>([^<]+)<\/UploadId>/)?.[1]?.trim();
  if (!uploadId) {
    throw new Error(`初始化 COS 分片上传返回异常: ${initXml}`);
  }

  const totalParts = Math.ceil(zipBuffer.length / partSizeBytes);
  const completedParts = new Array(totalParts);
  let nextIndex = 0;

  try {
    const workerCount = Math.min(concurrency, totalParts);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (true) {
          const index = nextIndex;
          nextIndex += 1;
          if (index >= totalParts) return;

          const partNumber = index + 1;
          const start = index * partSizeBytes;
          const end = Math.min(start + partSizeBytes, zipBuffer.length);
          const chunk = zipBuffer.subarray(start, end);
          const startedAt = Date.now();

          const partResponse = await cosRequest(
            config,
            {
              method: 'PUT',
              queryParams: { partNumber, uploadId },
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(chunk.length),
              },
              body: chunk,
              label: `上传 COS 分片 ${partNumber}/${totalParts}`,
              timeoutMs: partTimeoutMs,
              maxAttempts,
              retryDelayMs,
            },
            fetchImpl,
          );

          const rawEtag =
            partResponse.headers.get('etag') ||
            partResponse.headers.get('ETag') ||
            '';
          if (!rawEtag) {
            throw new Error(`COS 分片 ${partNumber} 响应缺少 ETag`);
          }
          const etag = rawEtag.startsWith('"') ? rawEtag : `"${rawEtag}"`;
          completedParts[index] = { partNumber, etag };
          const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
          const chunkMB = (chunk.length / 1024 / 1024).toFixed(2);
          console.log(
            `[deploy-scf]   分片 ${partNumber}/${totalParts} 已上传 (${chunkMB} MB, ${elapsedSec}s)`,
          );
        }
      }),
    );

    const completeXml = [
      '<CompleteMultipartUpload>',
      ...completedParts.map(({ partNumber, etag }) => {
        const safeEtag = etag
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;');
        return `<Part><PartNumber>${partNumber}</PartNumber><ETag>${safeEtag}</ETag></Part>`;
      }),
      '</CompleteMultipartUpload>',
    ].join('');

    const completeRes = await cosRequest(
      config,
      {
        method: 'POST',
        queryParams: { uploadId },
        headers: {
          'Content-Type': 'application/xml',
          'Content-Length': String(Buffer.byteLength(completeXml)),
        },
        body: completeXml,
        label: '合并 COS 分片',
        timeoutMs: Math.max(partTimeoutMs, 60_000),
        maxAttempts,
        retryDelayMs,
      },
      fetchImpl,
    );

    const completeBody = await completeRes.text();
    if (/<Error>/.test(completeBody)) {
      throw new Error(`合并 COS 分片返回错误: ${completeBody}`);
    }
  } catch (error) {
    // 清理未完成分片,避免在存储桶残留碎片
    await cosRequest(
      config,
      {
        method: 'DELETE',
        queryParams: { uploadId },
        label: '中止 COS 分片上传',
        timeoutMs: 15_000,
        maxAttempts: 1,
        retryDelayMs: 0,
      },
      fetchImpl,
    ).catch(() => {});
    throw error;
  }
}

async function uploadToCos(
  config,
  zipBuffer,
  fetchImpl,
  {
    timeoutMs = DEFAULT_COS_TIMEOUT_MS,
    partTimeoutMs = DEFAULT_COS_PART_TIMEOUT_MS,
    partSizeBytes = DEFAULT_COS_PART_SIZE_BYTES,
    concurrency = DEFAULT_COS_CONCURRENCY,
    maxAttempts = DEFAULT_MAX_ATTEMPTS,
    retryDelayMs = 3000,
  } = {},
) {
  if (zipBuffer.length <= partSizeBytes) {
    await uploadSingleToCos(config, zipBuffer, fetchImpl, {
      timeoutMs,
      maxAttempts,
      retryDelayMs,
    });
    return;
  }

  await uploadMultipartToCos(config, zipBuffer, fetchImpl, {
    partSizeBytes,
    partTimeoutMs,
    concurrency,
    maxAttempts,
    retryDelayMs,
    singleTimeoutMs: timeoutMs,
  });
}

async function waitForActive(
  config,
  fetchImpl,
  { maxAttempts = 24, intervalMs = 2500 } = {},
  apiOptions,
) {
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const res = await callScfApi(
      config,
      'GetFunction',
      {
        FunctionName: config.functionName,
        Namespace: config.namespace,
      },
      fetchImpl,
      apiOptions,
    );
    const status = res.Status;
    if (status === 'Active') {
      return res;
    }
    if (status === 'UpdateFailed' || status === 'CreateFailed') {
      throw new Error(
        `云函数部署失败 (${status}): ${res.StatusDesc || '请前往腾讯云控制台查看日志'}`,
      );
    }
    if (attempt < maxAttempts) {
      await sleep(intervalMs);
    }
  }
  throw new Error(
    '等待云函数进入 Active 状态超时,请前往腾讯云控制台确认部署状态',
  );
}

export async function deployScf(
  config,
  {
    fetchImpl = fetch,
    readZip = (file) => readFileSync(file),
    fileExists = existsSync,
    pollOptions,
    retryDelayMs = 3000,
    cosTimeoutMs = DEFAULT_COS_TIMEOUT_MS,
    cosPartTimeoutMs = DEFAULT_COS_PART_TIMEOUT_MS,
    cosPartSizeBytes = DEFAULT_COS_PART_SIZE_BYTES,
    cosConcurrency = DEFAULT_COS_CONCURRENCY,
    cosMaxAttempts = DEFAULT_MAX_ATTEMPTS,
    apiTimeoutMs = DEFAULT_API_TIMEOUT_MS,
    apiMaxAttempts = DEFAULT_MAX_ATTEMPTS,
  } = {},
) {
  if (!fileExists(config.zipPath)) {
    throw new Error(
      `找不到压缩包 ${config.zipPath},请先执行 npm run build:scf`,
    );
  }

  const apiOptions = {
    timeoutMs: apiTimeoutMs,
    maxAttempts: apiMaxAttempts,
    retryDelayMs,
  };
  const zipBuffer = readZip(config.zipPath);
  const sizeMB = (zipBuffer.length / 1024 / 1024).toFixed(2);
  console.log(
    `[deploy-scf] 1/3 上传 ${sizeMB} MB 到 COS: ${config.cosBucket}/${config.objectKey} (${config.cosRegion})...`,
  );
  await uploadToCos(config, zipBuffer, fetchImpl, {
    timeoutMs: cosTimeoutMs,
    partTimeoutMs: cosPartTimeoutMs,
    partSizeBytes: cosPartSizeBytes,
    concurrency: cosConcurrency,
    maxAttempts: cosMaxAttempts,
    retryDelayMs,
  });

  console.log(
    `[deploy-scf] 2/3 更新云函数代码: ${config.functionName} (${config.scfRegion}, namespace=${config.namespace})...`,
  );

  let bucketArg = config.cosBucketName;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await callScfApi(
        config,
        'UpdateFunctionCode',
        {
          FunctionName: config.functionName,
          Namespace: config.namespace,
          CodeSource: 'Cos',
          CosBucketName: bucketArg,
          CosObjectName: `/${config.objectKey}`,
          CosBucketRegion: config.cosRegion,
          Publish: config.publish,
        },
        fetchImpl,
        apiOptions,
      );
      break;
    } catch (error) {
      if (
        error.code === 'InvalidParameterValue.CosBucketName' &&
        bucketArg !== config.cosBucket
      ) {
        bucketArg = config.cosBucket;
        continue;
      }
      if (
        attempt < 5 &&
        (error.code === 'FailedOperation.FunctionStatusError' ||
          error.code === 'FailedOperation.UpdateFunctionCode')
      ) {
        await sleep(retryDelayMs);
        continue;
      }
      throw error;
    }
  }

  console.log('[deploy-scf] 3/3 等待云函数更新生效...');
  const fnInfo = await waitForActive(
    config,
    fetchImpl,
    pollOptions,
    apiOptions,
  );
  console.log(
    `[deploy-scf] 部署完成 ✅ 函数 ${fnInfo.FunctionName || config.functionName} 状态: ${fnInfo.Status}`,
  );
}

export async function main() {
  const skipIfUnconfigured = process.argv.includes('--skip-if-unconfigured');
  const config = normalizeConfig(process.env);
  if (!config.configured) {
    const message = `[deploy-scf] 尚未配置腾讯云部署密钥(${config.missing.join(', ')})。`;
    if (skipIfUnconfigured) {
      console.log(
        `${message} 已跳过云端推送,请按提示在 GitHub Secrets 中配置后自动生效。`,
      );
      return;
    }
    throw new Error(message);
  }

  await deployScf(config);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main().catch((error) => {
    console.error(`[deploy-scf] ❌ ${error.message}`);
    process.exitCode = 1;
  });
}
