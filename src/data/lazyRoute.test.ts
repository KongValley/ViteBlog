import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isChunkLoadError, reloadOnceForChunkError } from './lazyRoute.ts';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('isChunkLoadError', () => {
  it('识别各浏览器动态 import 404 与预加载错误', () => {
    assert.equal(
      isChunkLoadError(
        new TypeError(
          'Failed to fetch dynamically imported module: https://www.bitecss.cn/assets/Search-CngbSRuV.js',
        ),
      ),
      true,
    );
    assert.equal(
      isChunkLoadError(new TypeError('Importing a module script failed.')),
      true,
    );
    assert.equal(
      isChunkLoadError(
        new Error('error loading dynamically imported module: /assets/Foo.js'),
      ),
      true,
    );
    assert.equal(
      isChunkLoadError(new Error('Unable to preload CSS for /assets/a.css')),
      true,
    );
  });

  it('普通业务错误不会被误判为分片加载失败', () => {
    assert.equal(isChunkLoadError(new Error('Network timeout')), false);
    assert.equal(isChunkLoadError(null), false);
  });
});

describe('reloadOnceForChunkError', () => {
  it('同一路由冷却期内只刷新一次,换路由或过冷却期后允许再次刷新', () => {
    const storage = memoryStorage();
    let count = 0;
    const reload = () => {
      count += 1;
    };

    assert.equal(
      reloadOnceForChunkError({
        storage,
        pathname: '/search',
        search: '',
        reload,
        now: 1000,
      }),
      true,
    );
    assert.equal(count, 1);

    // 5 秒内同一路由再次报错不再刷新,防止断网死循环
    assert.equal(
      reloadOnceForChunkError({
        storage,
        pathname: '/search',
        search: '',
        reload,
        now: 6000,
      }),
      false,
    );
    assert.equal(count, 1);

    // 换了路由或超过 15 秒冷却期后允许再次自愈刷新
    assert.equal(
      reloadOnceForChunkError({
        storage,
        pathname: '/tags',
        search: '',
        reload,
        now: 7000,
      }),
      true,
    );
    assert.equal(count, 2);

    assert.equal(
      reloadOnceForChunkError({
        storage,
        pathname: '/tags',
        search: '',
        reload,
        now: 25000,
      }),
      true,
    );
    assert.equal(count, 3);
  });

  it('sessionStorage 不可用时不触发刷新,避免死循环', () => {
    let count = 0;
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    assert.equal(
      reloadOnceForChunkError({
        storage: broken,
        pathname: '/search',
        reload: () => {
          count += 1;
        },
      }),
      false,
    );
    assert.equal(count, 0);
  });
});
