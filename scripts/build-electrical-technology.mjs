import fs from 'node:fs';
import path from 'node:path';

const [sourcePath, jsonPath, snapshotPath, markdownPath] = process.argv.slice(2);
if (!sourcePath || !jsonPath || !snapshotPath || !markdownPath) {
  throw new Error('用法：node build-electrical-technology.mjs <电工技术.txt> <json> <源文件快照> <markdown>');
}

const chapterMap = new Map([
  ['一、电路的基本概念与基本定律', { key: 'circuit-basics', label: '电路的基本概念与基本定律' }],
  ['二、线性电阻电路的等效变换与分析', { key: 'resistive-analysis', label: '线性电阻电路的等效变换与分析' }],
  ['三、电路定理', { key: 'circuit-theorems', label: '电路定理' }],
  ['四、正弦稳态电路的分析', { key: 'sinusoidal-steady-state', label: '正弦稳态电路的分析' }],
  ['五、三相电路的基本概念和计算', { key: 'three-phase', label: '三相电路的基本概念和计算' }],
  ['六、常用电量的测量', { key: 'measurement', label: '常用电量的测量' }],
  ['七、安全用电', { key: 'electrical-safety', label: '安全用电' }],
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
    title: '电工技术知识',
    version: 'electrical_technology_31_chapters_v1',
    source: path.basename(sourcePath),
    record_count: items.length,
    presentation: 'seven_chapters_numbered_single_item',
    source_note: '按用户提供TXT原文结构同步；不代表已完成专业正确性审校。',
    chapters,
  },
  items,
};

if (items.length !== 31) throw new Error(`解析得到${items.length}条，预期31条`);
const expectedCounts = {
  'circuit-basics': 6,
  'resistive-analysis': 5,
  'circuit-theorems': 4,
  'sinusoidal-steady-state': 5,
  'three-phase': 5,
  measurement: 3,
  'electrical-safety': 3,
};
for (const [key, expected] of Object.entries(expectedCounts)) {
  const actual = items.filter(item => item.chapter === key).length;
  if (actual !== expected) throw new Error(`${key}解析得到${actual}条，预期${expected}条`);
}
if (unclassified.length) throw new Error(`发现未归类文本：${unclassified.join(' / ')}`);

fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
fs.mkdirSync(path.dirname(markdownPath), { recursive: true });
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
