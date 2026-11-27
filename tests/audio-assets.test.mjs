import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

test('17 个原创音频全部登记且真实存在', async () => {
  const manifest = JSON.parse(await readFile('assets/game/manifest.json', 'utf8'));
  assert.equal(manifest.audio.length, 17);
  assert.equal(new Set(manifest.audio).size, 17);
  let total = 0;
  for (const key of manifest.audio) {
    assert.match(key, /\.mp3$/);
    const info = await stat(`assets/game/audio/${key}`);
    assert.ok(info.size > 500, `${key} 文件异常小`);
    total += info.size;
  }
  assert.ok(total < 15 * 1024 * 1024, '音频总大小应控制在 15MB 内');
});
