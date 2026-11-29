import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

// 回归测试：`/meow-memory/*` 路由的鉴权闸（#57 移植自上游，#78 懒解析）。
// src/auth-gate.ts 是 TS，用 esbuild 现编译成 ESM 再导入，避免为测试引入运行期依赖。
const root = mkdtempSync(join(tmpdir(), 'dsh-meow-auth-gate-'))

function fakeRes() {
  const state = { status: 0, body: '', headers: undefined }
  return {
    state,
    writeHead(status, headers) { state.status = status; state.headers = headers },
    end(body) { state.body = body ?? '' },
  }
}

function ctxWith(connection) {
  return { get: (name) => (name === 'connection' ? connection : undefined), logger: { warn() {} } }
}

try {
  const outfile = join(root, 'auth-gate.mjs')
  await build({
    entryPoints: [fileURLToPath(new URL('./src/auth-gate.ts', import.meta.url))],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'node',
    logLevel: 'silent',
  })
  const { authGate, authGateLazy } = await import(pathToFileURL(outfile).href)

  // 1) 官方闸返回 403：拒绝，handler 不执行
  {
    const res = fakeRes()
    let ran = 0
    authGateLazy(ctxWith({ requestRejection: () => 403 }), () => { ran += 1 })({ headers: { host: '127.0.0.1:3000' } }, res)
    assert.equal(res.state.status, 403)
    assert.equal(res.state.body, 'forbidden')
    assert.equal(ran, 0)
  }

  // 2) 官方闸返回 401：拒绝，文案区分 unauthorized
  {
    const res = fakeRes()
    let ran = 0
    authGateLazy(ctxWith({ requestRejection: () => 401 }), () => { ran += 1 })({ headers: { host: '127.0.0.1:3000' } }, res)
    assert.equal(res.state.status, 401)
    assert.equal(res.state.body, 'unauthorized')
    assert.equal(ran, 0)
  }

  // 3) 官方闸放行（undefined）：handler 执行
  {
    const res = fakeRes()
    let ran = 0
    authGateLazy(ctxWith({ requestRejection: () => undefined }), () => { ran += 1 })({ headers: { host: '127.0.0.1:3000' } }, res)
    assert.equal(ran, 1)
    assert.equal(res.state.status, 0)
  }

  // 4) connection 缺失：降级环回 fence，跨站必须拦下，且 onDegraded 只提示一次
  {
    let degraded = 0
    const gate = authGateLazy(ctxWith(undefined), () => { throw new Error('handler must not run') }, {
      onDegraded: () => { degraded += 1 },
    })
    const res = fakeRes()
    gate({ headers: { host: '127.0.0.1:3000', 'sec-fetch-site': 'cross-site' } }, res)
    assert.equal(res.state.status, 403)
    assert.equal(degraded, 1)
    // 第二次仍拦，但不再重复提示
    gate({ headers: { host: '127.0.0.1:3000', 'sec-fetch-site': 'cross-site' } }, fakeRes())
    assert.equal(degraded, 1)
  }

  // 5) connection 缺失：环回 + 无 Origin 放行（保留本机可用）
  {
    const res = fakeRes()
    let ran = 0
    authGateLazy(ctxWith(undefined), () => { ran += 1 })({ headers: { host: '127.0.0.1:3000' } }, res)
    assert.equal(ran, 1)
  }

  // 6) connection 缺失 + 非环回 Host：降级 fence 也拒绝
  {
    const res = fakeRes()
    authGateLazy(ctxWith(undefined), () => { throw new Error('handler must not run') })({ headers: { host: '192.168.1.9:3000' } }, res)
    assert.equal(res.state.status, 403)
  }

  // 7) 显式传入 undefined 的 authGate：保守 503（不允许"无闸即放行"）
  {
    const res = fakeRes()
    let ran = 0
    authGate(undefined, () => { ran += 1 })({ headers: { host: '127.0.0.1:3000' } }, res)
    assert.equal(res.state.status, 503)
    assert.equal(ran, 0)
  }

  console.log('PASS auth gate: 403/401 reject, allow, loopback fallback, 503 when service absent')
} finally {
  rmSync(root, { recursive: true, force: true })
}
