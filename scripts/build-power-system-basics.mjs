import fs from 'node:fs';
import path from 'node:path';

const [sourcePath, jsonPath, snapshotPath, markdownPath] = process.argv.slice(2);
if (!sourcePath || !jsonPath || !snapshotPath || !markdownPath) {
  throw new Error('用法：node build-power-system-basics.mjs <电力系统.txt> <json> <源文件快照> <markdown>');
}

const chapterMap = new Map([
  ['一、电力系统的基本概念和运行的基本要求', { key: 'system-basics', label: '电力系统的基本概念和运行的基本要求' }],
  ['二、电能生产、传输、分配和使用的基本概念', { key: 'energy-flow', label: '电能生产、传输、分配和使用的基本概念' }],
  ['三、电力系统的电压等级和电能质量', { key: 'voltage-quality', label: '电力系统的电压等级和电能质量' }],
  ['四、新型电力系统的基本概念和核心特征', { key: 'new-power-system', label: '新型电力系统的基本概念和核心特征' }],
  ['五、新型储能技术的作用、分类和工作原理', { key: 'storage', label: '新型储能技术的作用、分类和工作原理' }],
  ['六、输变配设备的主要类型和作用', { key: 'equipment', label: '输变配设备的主要类型和作用' }],
]);

const source = fs.readFileSync(sourcePath, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const lines = source.split('\n').map(line => line.replace(/[ \t]+$/g, ''));
const items = [];
const unclassified = [];
let chapter = null;
let current = null;

function finishCurrent() {
  if (!current) return;
  while (current.lines.length && !current.lines[0].trim()) current.lines.shift();
  while (current.lines.length && !current.lines.at(-1).trim()) current.lines.pop();
  current.content = current.lines.join('\n').trim();
  delete current.lines;
  items.push(current);
  current = null;
}

for (const rawLine of lines) {
  const line = rawLine.trim();
  if (chapterMap.has(line)) {
    finishCurrent();
    chapter = chapterMap.get(line);
    continue;
  }
  const pointMatch = line.match(/^(\d+)、\s*(.+)$/);
  if (pointMatch && chapter) {
    finishCurrent();
    current = {
      id: items.length + 1,
      title: pointMatch[2].trim(),
      content: '',
      chapter: chapter.key,
      lines: [],
    };
    continue;
  }
  if (current) current.lines.push(rawLine.replace(/^\t+/, match => '  '.repeat(match.length)));
  else if (line) unclassified.push(line);
}
finishCurrent();

items.forEach((item, index) => { item.id = index + 1; });
const chapters = [...chapterMap.values()].map(entry => ({
  ...entry,
  count: items.filter(item => item.chapter === entry.key).length,
}));
const payload = {
  metadata: {
    title: '电力系统基础知识',
    version: 'power_system_basics_24_chapters_v3',
    source: path.basename(sourcePath),
    record_count: items.length,
    presentation: 'six_chapters_numbered_single_item',
    source_note: '按用户提供TXT原文结构同步；原文中的可疑表述不代表已完成专业正确性审校。',
    chapters,
  },
  items,
};

if (items.length !== 24) throw new Error(`解析得到${items.length}条，预期24条`);
const expectedCounts = { 'system-basics': 3, 'energy-flow': 5, 'voltage-quality': 2, 'new-power-system': 5, storage: 4, equipment: 5 };
for (const [key, expected] of Object.entries(expectedCounts)) {
  const actual = items.filter(item => item.chapter === key).length;
  if (actual !== expected) throw new Error(`${key}解析得到${actual}条，预期${expected}条`);
}
if (unclassified.length) throw new Error(`发现未归类文本：${unclassified.join(' / ')}`);

fs.writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
fs.writeFileSync(snapshotPath, source.endsWith('\n') ? source : `${source}\n`, 'utf8');
const markdown = chapters.map(chapterEntry => {
  const body = items.filter(item => item.chapter === chapterEntry.key).map((item, index) => (
    `## ${index + 1}、${item.title}\n\n${item.content}`
  )).join('\n\n');
  return `# ${chapterEntry.label}\n\n${body}`;
}).join('\n\n');
fs.writeFileSync(markdownPath, `${markdown}\n`, 'utf8');

console.log(JSON.stringify({ record_count: items.length, chapters }, null, 2));
