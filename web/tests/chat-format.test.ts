import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseChat, parseInline } from '../lib/chat-format.ts';

test('arma títulos, listas y párrafos', () => {
  const b = parseChat('## Resumen\nEstás en **MarTwin**.\nY en LabNexus.\n\n- uno\n- `dos`\n\n1. a\n2. b\n---\n```\nx = 1\n```');
  assert.deepEqual(b.map((x) => x.t), ['h', 'p', 'ul', 'ol', 'hr', 'pre']);
  assert.equal((b[1] as any).lines.length, 2);
  assert.deepEqual((b[1] as any).lines[0][1], { t: 'b', v: 'MarTwin' });
  assert.deepEqual((b[2] as any).items[1][0], { t: 'code', v: 'dos' });
  assert.equal((b[5] as any).v, 'x = 1');
});

test('solo acepta links http y no toma guiones bajos de nombres', () => {
  assert.deepEqual(parseInline('[ver](javascript:alert(1))'), [{ t: 'text', v: '[ver](javascript:alert(1))' }]);
  assert.equal(parseInline('[doc](https://a.com/x)')[0].t, 'link');
  assert.deepEqual(parseInline('muhle_vct_app'), [{ t: 'text', v: 'muhle_vct_app' }]);
  assert.deepEqual(parseInline('2 * 3 * 4'), [{ t: 'text', v: '2 * 3 * 4' }]);
});
