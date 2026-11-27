// 生成离线发布包；只使用 Node 内置模块，zip 条目逐个检查 .env 和 sk-。
import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, relative, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'dist/999days-v1.0.zip');
const ROOT_FILES = [
  'index.html', 'src', 'assets', 'server.mjs', '.env.example',
  '启动校园模型.bat', '开始游戏.bat', 'README.md', 'CREDITS.md', 'package.json', 'scripts/tts-reference.py',
  'node_modules/three/build', 'node_modules/three/examples/jsm', 'node_modules/three/LICENSE',
];

function filesOf(path) {
  const absolute = resolve(ROOT, path);
  const stat = statSync(absolute);
  if (stat.isFile()) return [absolute];
  const files = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const child = join(path, entry.name);
    if (entry.isDirectory()) files.push(...filesOf(child));
    else if (entry.isFile()) files.push(resolve(ROOT, child));
  }
  return files;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  // 固定时间使同一文件集合生成同样的 zip。
  const dosTime = 0;
  const dosDate = ((2023 - 1980) << 9) | (3 << 5) | 1;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const data = entry.data;
    const deflated = deflateRawSync(data, { level: 9 });
    const compressed = deflated.length < data.length ? deflated : data;
    const method = compressed === data ? 0 : 8;
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6); // UTF-8 文件名
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + compressed.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, ...centralParts, end]);
}

const files = [...new Set(ROOT_FILES.flatMap(filesOf))].sort();
const TEXT_EXTENSIONS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.md', '.bat', '.svg', '.txt', '.example', '.gitkeep']);
const entries = [];
for (const file of files) {
  const name = relative(ROOT, file).replaceAll('\\', '/');
  if (name === '.env' || name.endsWith('/.env')) throw new Error(`发布包不能包含 .env：${name}`);
  if (name.startsWith('dist/') || name.startsWith('tmp/') || name.startsWith('tests/') || name.startsWith('docs/') || name.startsWith('.git/') || name.includes('playwright-core')) {
    throw new Error(`白名单混入排除项：${name}`);
  }
  const data = readFileSync(file);
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  if (TEXT_EXTENSIONS.has(extension) && /\bsk-[A-Za-z0-9_-]{16,}/.test(data.toString('utf8'))) throw new Error(`文本文件包含疑似 API Key：${name}`);
  entries.push({ name, data });
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, makeZip(entries));
console.log(`已生成 ${relative(ROOT, OUT)}：${entries.length} 个文件，${(statSync(OUT).size / 1024 / 1024).toFixed(1)} MB`);
console.log('检查通过：无 .env、文本条目无 sk-、无 tests/docs/tmp/.git/playwright-core。');
