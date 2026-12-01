import fs from 'node:fs';
import path from 'node:path';

const [sourcePath, jsonPath, snapshotPath, markdownPath] = process.argv.slice(2);
if (!sourcePath || !jsonPath || !snapshotPath || !markdownPath) {
  throw new Error('用法：node build-computer-basics.mjs <计算机.txt> <json> <源文件快照> <markdown>');
}

const chapterMap = new Map([
  ['一、计算机硬件基础', { key: 'hardware', label: '计算机硬件基础' }],
  ['二、计算机软件基础', { key: 'software', label: '计算机软件基础' }],
  ['三、网络技术基础', { key: 'network', label: '网络技术基础' }],
  ['四、信息安全技术', { key: 'security', label: '信息安全技术' }],
  ['五、信息科学前沿', { key: 'emerging', label: '信息科学前沿' }],
]);

const source = fs.readFileSync(sourcePath, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const lines = source.split('\n').map(line => line.replace(/[ \t]+$/g, ''));
const items = [];
let chapter = null;
let current = null;
const trailingNotes = [];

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
      sourceNumber: Number(pointMatch[1]),
      lines: [],
    };
    continue;
  }
  if (current) current.lines.push(rawLine.replace(/^\t+/, match => '  '.repeat(match.length)));
  else if (line) trailingNotes.push(line);
}
finishCurrent();

const equivalenceLine = '硬件和软件具有逻辑上的等效性，硬件实现执行速度看、成本高、修改困难，软件则正好相反';
const equivalenceIndex = items.findIndex(item => item.content.includes(equivalenceLine));
if (equivalenceIndex >= 0) {
  items[equivalenceIndex].content = items[equivalenceIndex].content
    .split('\n')
    .filter(line => line.trim() !== equivalenceLine)
    .join('\n')
    .trim();
  const softwareDefinition = items.find(item => item.chapter === 'software' && item.sourceNumber === 1);
  if (softwareDefinition) softwareDefinition.content += `\n\n${equivalenceLine}`;
}

items.forEach((item, index) => {
  item.id = index + 1;
  delete item.sourceNumber;
});

const chapters = [...chapterMap.values()].map(entry => ({
  ...entry,
  count: items.filter(item => item.chapter === entry.key).length,
}));
const payload = {
  metadata: {
    title: '计算机基础知识',
    version: 'computer_basics_24_chapters_v3',
    source: path.basename(sourcePath),
    record_count: items.length,
    presentation: 'five_chapters_numbered_single_item',
    chapters,
  },
  items,
};

if (items.length !== 24) throw new Error(`解析得到${items.length}条，预期24条`);
const expectedCounts = { hardware: 6, software: 3, network: 7, security: 4, emerging: 4 };
for (const [key, expected] of Object.entries(expectedCounts)) {
  const actual = items.filter(item => item.chapter === key).length;
  if (actual !== expected) throw new Error(`${key}解析得到${actual}条，预期${expected}条`);
}
if (trailingNotes.length) throw new Error(`发现未归类文本：${trailingNotes.join(' / ')}`);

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
