import test from 'node:test';
import assert from 'node:assert/strict';
import { describeLocalServiceError, readServiceResponse } from '../chinese-chess/rootgene/service-response.mjs';

test('reports outdated services instead of exposing an HTML JSON parsing error', async () => {
  const response = new Response('<!DOCTYPE html>', { status: 404, headers: { 'content-type': 'text/html' } });
  await assert.rejects(() => readServiceResponse(response, '无法生成编号'), /不支持此接口.*重启/);
});

test('preserves service errors and signals uncertain outcomes for invalid responses', async () => {
  const error = Response.json({ error: '编号已存在' }, { status: 409 });
  await assert.rejects(() => readServiceResponse(error, '保存失败'), /编号已存在/);
  const html = new Response('<html>', { status: 500, headers: { 'content-type': 'text/html' } });
  await assert.rejects(() => readServiceResponse(html, '保存失败'), /结果可能未知/);
  const invalid = new Response('{invalid', { headers: { 'content-type': 'application/json' } });
  await assert.rejects(() => readServiceResponse(invalid, '保存失败'), /JSON 无效.*结果可能未知/);
  assert.deepEqual(await readServiceResponse(Response.json({ id: 'test' }), '保存失败'), { id: 'test' });
});

test('explains how to restore the local service when a fetch cannot connect', () => {
  for (const message of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
    assert.match(describeLocalServiceError(new TypeError(message)), /端口 8787.*Start MindsEvo local engine server/);
  }
  assert.equal(describeLocalServiceError(new Error('保存被拒绝')), '保存被拒绝');
});
