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
