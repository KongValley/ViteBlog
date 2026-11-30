import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deployScf,
  normalizeConfig,
  signCosRequest,
  signTc3Request,
  stripBucketAppId,
} from './deploy-scf.mjs';

test('stripBucketAppId 去除末尾 -APPID 后缀', () => {
  assert.equal(stripBucketAppId('viteblog-1250000000'), 'viteblog');
  assert.equal(stripBucketAppId('my-blog-prod-1301234567'), 'my-blog-prod');
  assert.equal(stripBucketAppId('viteblog'), 'viteblog');
});

test('normalizeConfig 处理未配置、缺项与完整配置', () => {
  assert.deepEqual(normalizeConfig({}), {
    configured: false,
    missing: [
      'TENCENT_SECRET_ID',
      'TENCENT_SECRET_KEY',
      'SCF_REGION',
      'SCF_FUNCTION_NAME',
      'COS_BUCKET',
    ],
  });

  assert.throws(
    () =>
      normalizeConfig({
        TENCENT_SECRET_ID: 'id',
        SCF_REGION: 'ap-guangzhou',
      }),
    /缺少环境变量/,
  );

  const cfg = normalizeConfig({
    TENCENT_SECRET_ID: 'ak',
    TENCENT_SECRET_KEY: 'sk',
    SCF_REGION: 'ap-guangzhou',
    SCF_FUNCTION_NAME: 'my-blog',
    COS_BUCKET: 'viteblog-1250000000',
    COS_OBJECT_KEY: '/custom/blog.zip',
  });
  assert.equal(cfg.configured, true);
  assert.equal(cfg.cosBucket, 'viteblog-1250000000');
  assert.equal(cfg.cosBucketName, 'viteblog');
  assert.equal(cfg.cosRegion, 'ap-guangzhou');
  assert.equal(cfg.objectKey, 'custom/blog.zip');
  assert.equal(cfg.namespace, 'default');
  assert.equal(cfg.publish, 'FALSE');
});

test('signCosRequest 与 signTc3Request 生成确定性官方格式签名', () => {
  const cosAuth = signCosRequest({
    secretId: 'AKIDtest',
    secretKey: 'SKtest',
    method: 'PUT',
    host: 'viteblog-1250000000.cos.ap-guangzhou.myqcloud.com',
    pathname: '/viteblog/scf-blog.zip',
    nowSeconds: 1700000000,
    ttlSeconds: 900,
  });
  assert.match(
    cosAuth,
    /^q-sign-algorithm=sha1&q-ak=AKIDtest&q-sign-time=1700000000;1700000900&q-key-time=1700000000;1700000900&q-header-list=host&q-url-param-list=&q-signature=[0-9a-f]{40}$/,
  );

  const tc3 = signTc3Request({
    secretId: 'AKIDtest',
    secretKey: 'SKtest',
    region: 'ap-guangzhou',
    action: 'UpdateFunctionCode',
    payload: { FunctionName: 'my-blog' },
    timestamp: 1700000000,
  });
  assert.match(
    tc3.headers.Authorization,
    /^TC3-HMAC-SHA256 Credential=AKIDtest\/2023-11-14\/scf\/tc3_request, SignedHeaders=content-type;host;x-tc-action, Signature=[0-9a-f]{64}$/,
  );
  assert.equal(tc3.headers['X-TC-Action'], 'UpdateFunctionCode');
  assert.equal(tc3.headers['X-TC-Region'], 'ap-guangzhou');
  assert.equal(tc3.headers['X-TC-Version'], '2018-04-16');
});

test('deployScf 按顺序上传 COS、调用 UpdateFunctionCode 并轮询 GetFunction', async () => {
  const calls = [];
  let getCount = 0;

  const mockFetch = async (url, options) => {
    calls.push({
      url,
      method: options.method,
      body: options.body,
      headers: options.headers,
    });
    if (url.includes('.cos.')) {
      return new Response('', { status: 200 });
    }
    const action = options.headers['X-TC-Action'];
    if (action === 'UpdateFunctionCode') {
      const payload = JSON.parse(options.body);
      assert.equal(payload.CosBucketName, 'viteblog');
      assert.equal(payload.CosObjectName, '/viteblog/scf-blog.zip');
      assert.equal(payload.CodeSource, 'Cos');
      return new Response(
        JSON.stringify({ Response: { RequestId: 'req-1' } }),
        { status: 200 },
      );
    }
    if (action === 'GetFunction') {
      getCount += 1;
      const status = getCount === 1 ? 'Updating' : 'Active';
      return new Response(
        JSON.stringify({
          Response: {
            FunctionName: 'my-blog',
            Status: status,
            RequestId: 'req-2',
          },
        }),
        { status: 200 },
      );
    }
    throw new Error(`unexpected action: ${action}`);
  };

  const config = normalizeConfig({
    TENCENT_SECRET_ID: 'ak',
    TENCENT_SECRET_KEY: 'sk',
    SCF_REGION: 'ap-guangzhou',
    SCF_FUNCTION_NAME: 'my-blog',
    COS_BUCKET: 'viteblog-1250000000',
  });

  await deployScf(config, {
    fetchImpl: mockFetch,
    fileExists: () => true,
    readZip: () => Buffer.from('fake-zip-bytes'),
    pollOptions: { maxAttempts: 5, intervalMs: 1 },
  });

  assert.equal(calls.length, 4);
  assert.equal(calls[0].method, 'PUT');
  assert.equal(
    calls[0].url,
    'https://viteblog-1250000000.cos.ap-guangzhou.myqcloud.com/viteblog/scf-blog.zip',
  );
  assert.equal(calls[1].headers['X-TC-Action'], 'UpdateFunctionCode');
  assert.equal(calls[2].headers['X-TC-Action'], 'GetFunction');
  assert.equal(calls[3].headers['X-TC-Action'], 'GetFunction');
});

function testConfig() {
  return normalizeConfig({
    TENCENT_SECRET_ID: 'ak',
    TENCENT_SECRET_KEY: 'sk',
    SCF_REGION: 'ap-guangzhou',
    SCF_FUNCTION_NAME: 'my-blog',
    COS_BUCKET: 'viteblog-1250000000',
  });
}

test('COS 上传超时或 5xx 时按次数重试并最终成功', async () => {
  let cosCalls = 0;

  const mockFetch = async (url, options) => {
    if (url.includes('.cos.')) {
      cosCalls += 1;
      if (cosCalls === 1) {
        // 首次模拟挂起直到 AbortSignal 触发超时
        return await new Promise((_, reject) => {
          options.signal.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        });
      }
      if (cosCalls === 2) {
        return new Response('service unavailable', { status: 503 });
      }
      return new Response('', { status: 200 });
    }
    const action = options.headers['X-TC-Action'];
    if (action === 'UpdateFunctionCode') {
      return new Response(
        JSON.stringify({ Response: { RequestId: 'req-1' } }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        Response: { FunctionName: 'my-blog', Status: 'Active' },
      }),
      { status: 200 },
    );
  };

  await deployScf(testConfig(), {
    fetchImpl: mockFetch,
    fileExists: () => true,
    readZip: () => Buffer.from('zip'),
    pollOptions: { maxAttempts: 2, intervalMs: 1 },
    cosTimeoutMs: 20,
    cosMaxAttempts: 3,
    retryDelayMs: 0,
  });

  assert.equal(cosCalls, 3);
});

test('大文件走 COS 分片上传并在单个分片超时后仅重传该分片', async () => {
  const partAttempts = new Map();
  let completeBody = '';
  let aborted = false;

  const mockFetch = async (url, options) => {
    const parsed = new URL(url);
    if (parsed.hostname.includes('.cos.')) {
      if (options.method === 'POST' && parsed.searchParams.has('uploads')) {
        assert.match(
          options.headers.Authorization,
          /q-url-param-list=uploads&/,
        );
        return new Response(
          '<InitiateMultipartUploadResult><UploadId>up-123</UploadId></InitiateMultipartUploadResult>',
          { status: 200 },
        );
      }
      if (options.method === 'PUT' && parsed.searchParams.has('partNumber')) {
        const partNum = parsed.searchParams.get('partNumber');
        assert.match(
          options.headers.Authorization,
          /q-url-param-list=partnumber;uploadid&/,
        );
        const count = (partAttempts.get(partNum) ?? 0) + 1;
        partAttempts.set(partNum, count);
        if (partNum === '2' && count === 1) {
          return await new Promise(() => {});
        }
        return new Response('', {
          status: 200,
          headers: { ETag: `"etag-${partNum}"` },
        });
      }
      if (options.method === 'POST' && parsed.searchParams.has('uploadId')) {
        completeBody = options.body;
        return new Response('<CompleteMultipartUploadResult/>', {
          status: 200,
        });
      }
      if (options.method === 'DELETE' && parsed.searchParams.has('uploadId')) {
        aborted = true;
        return new Response('', { status: 204 });
      }
    }
    const action = options.headers['X-TC-Action'];
    if (action === 'UpdateFunctionCode') {
      return new Response(
        JSON.stringify({ Response: { RequestId: 'req-1' } }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        Response: { FunctionName: 'my-blog', Status: 'Active' },
      }),
      { status: 200 },
    );
  };

  await deployScf(testConfig(), {
    fetchImpl: mockFetch,
    fileExists: () => true,
    readZip: () => Buffer.from('1234567890ab'),
    pollOptions: { maxAttempts: 2, intervalMs: 1 },
    cosPartSizeBytes: 5,
    cosPartTimeoutMs: 20,
    cosConcurrency: 2,
    cosMaxAttempts: 3,
    retryDelayMs: 0,
  });

  assert.equal(aborted, false);
  assert.equal(partAttempts.get('1'), 1);
  assert.equal(partAttempts.get('2'), 2);
  assert.equal(partAttempts.get('3'), 1);
  assert.equal(
    completeBody,
    '<CompleteMultipartUpload><Part><PartNumber>1</PartNumber><ETag>"etag-1"</ETag></Part><Part><PartNumber>2</PartNumber><ETag>"etag-2"</ETag></Part><Part><PartNumber>3</PartNumber><ETag>"etag-3"</ETag></Part></CompleteMultipartUpload>',
  );
});

test('COS 返回 403 权限错误时不重试,超时耗尽则抛出明确超时错误', async () => {
  let forbiddenCalls = 0;
  await assert.rejects(
    () =>
      deployScf(testConfig(), {
        fetchImpl: async () => {
          forbiddenCalls += 1;
          return new Response('AccessDenied', { status: 403 });
        },
        fileExists: () => true,
        readZip: () => Buffer.from('zip'),
        cosMaxAttempts: 3,
        retryDelayMs: 0,
      }),
    /上传 COS 失败 \(HTTP 403\)/,
  );
  assert.equal(forbiddenCalls, 1);

  let timeoutCalls = 0;
  await assert.rejects(
    () =>
      deployScf(testConfig(), {
        fetchImpl: async () => {
          timeoutCalls += 1;
          return await new Promise(() => {});
        },
        fileExists: () => true,
        readZip: () => Buffer.from('zip'),
        cosTimeoutMs: 15,
        cosMaxAttempts: 2,
        retryDelayMs: 0,
      }),
    /请求超时/,
  );
  assert.equal(timeoutCalls, 2);
});

test('SCF API 遇到偶发网络错误时自动重试', async () => {
  let updateCalls = 0;

  const mockFetch = async (url, options) => {
    if (url.includes('.cos.')) {
      return new Response('', { status: 200 });
    }
    const action = options.headers['X-TC-Action'];
    if (action === 'UpdateFunctionCode') {
      updateCalls += 1;
      if (updateCalls === 1) {
        throw new TypeError('fetch failed', {
          cause: Object.assign(new Error('reset'), { code: 'ECONNRESET' }),
        });
      }
      return new Response(
        JSON.stringify({ Response: { RequestId: 'req-1' } }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        Response: { FunctionName: 'my-blog', Status: 'Active' },
      }),
      { status: 200 },
    );
  };

  await deployScf(testConfig(), {
    fetchImpl: mockFetch,
    fileExists: () => true,
    readZip: () => Buffer.from('zip'),
    pollOptions: { maxAttempts: 2, intervalMs: 1 },
    apiMaxAttempts: 2,
    retryDelayMs: 0,
  });

  assert.equal(updateCalls, 2);
});

test('COS 初始化分片上传返回 403 时自动回退为单次 PUT 上传', async () => {
  const seen = [];
  const mockFetch = async (url, options) => {
    const parsed = new URL(url);
    if (parsed.hostname.includes('.cos.')) {
      seen.push(`${options.method}${parsed.search}`);
      if (options.method === 'POST' && parsed.searchParams.has('uploads')) {
        return new Response('AccessDenied', { status: 403 });
      }
      if (options.method === 'PUT' && !parsed.search) {
        return new Response('', { status: 200 });
      }
    }
    const action = options.headers['X-TC-Action'];
    if (action === 'UpdateFunctionCode') {
      return new Response(
        JSON.stringify({ Response: { RequestId: 'req-1' } }),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        Response: { FunctionName: 'my-blog', Status: 'Active' },
      }),
      { status: 200 },
    );
  };

  await deployScf(testConfig(), {
    fetchImpl: mockFetch,
    fileExists: () => true,
    readZip: () => Buffer.from('1234567890ab'),
    pollOptions: { maxAttempts: 2, intervalMs: 1 },
    cosPartSizeBytes: 5,
    retryDelayMs: 0,
  });

  assert.deepEqual(seen, ['POST?uploads', 'PUT']);
});
