import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(scriptDir, '..');
const projectRoot = path.resolve(siteRoot, '..', '..');
const sourceDir = path.join(projectRoot, '_知识模块源文件', '03_数学基础');
const desktopSource = path.join(process.env.USERPROFILE || '', 'Desktop', '数学.txt');
const inputPath = process.argv[2] ? path.resolve(process.argv[2]) : desktopSource;

const SUBJECTS = [
  { marker: '一', source: '高数', key: 'calculus', label: '高等数学' },
  { marker: '二', source: '线性代数', key: 'linear-algebra', label: '线性代数' },
  { marker: '三', source: '概率论', key: 'probability-statistics', label: '概率论与数理统计' },
  { marker: '四', source: '大学数学的应用与实践', key: 'applications', label: '大学数学的应用与实践' },
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(inputPath)) fail(`找不到数学源文件：${inputPath}`);

const raw = fs.readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const lines = raw.split('\n').map(line => line.replace(/[ \t]+$/g, ''));
const subjectByMarker = new Map(SUBJECTS.map(subject => [subject.marker, subject]));
const subjects = [];
const items = [];
let currentSubject = null;
let currentItem = null;

function finishItem() {
  if (!currentItem) return;
  while (currentItem.contentLines.length && !currentItem.contentLines[0].trim()) currentItem.contentLines.shift();
  while (currentItem.contentLines.length && !currentItem.contentLines.at(-1).trim()) currentItem.contentLines.pop();
  currentItem.content = currentItem.contentLines.join('\n').trim();
  delete currentItem.contentLines;
  items.push(currentItem);
  currentSubject.chapters.push({ key: currentItem.chapter, label: currentItem.title, description: '', count: 1 });
  currentItem = null;
}

function startSubject(marker, heading) {
  finishItem();
  const definition = subjectByMarker.get(marker);
  if (!definition) fail(`无法识别学科编号：${marker}`);
  if (subjects.some(subject => subject.key === definition.key)) fail(`学科重复：${definition.label}`);
  if (!heading.startsWith(definition.source)) fail(`学科标题不匹配：${heading}`);
  currentSubject = { source: definition.source, key: definition.key, label: definition.label, chapters: [] };
  subjects.push(currentSubject);
  if (definition.key === 'applications') {
    const embeddedTitle = heading.match(/[（(]([^）)]+)[）)]?$/)?.[1]?.trim() || '人工智能的数学基础';
    currentItem = { title: embeddedTitle, contentLines: [], subject: definition.key, chapter: `${definition.key}-1` };
  }
}

function startItem(number, title) {
  if (!currentSubject) fail(`知识点“${title}”之前缺少学科标题`);
  if (currentSubject.key === 'applications') fail(`应用实践分类不应再出现编号知识点：${title}`);
  finishItem();
  const expected = currentSubject.chapters.length + 1;
  if (number !== expected) fail(`${currentSubject.label}编号不连续：得到${number}，预期${expected}`);
  currentItem = { title: title.trim(), contentLines: [], subject: currentSubject.key, chapter: `${currentSubject.key}-${number}` };
}

for (const sourceLine of lines) {
  const trimmed = sourceLine.trim();
  if (!trimmed) {
    if (currentItem) currentItem.contentLines.push('');
    continue;
  }
  const subjectMatch = trimmed.match(/^([一二三四])、\s*(.+)$/);
  if (subjectMatch) {
    startSubject(subjectMatch[1], subjectMatch[2].trim());
    continue;
  }
  const itemMatch = trimmed.match(/^(\d+)、\s*(.+)$/);
  if (itemMatch) {
    startItem(Number(itemMatch[1]), itemMatch[2]);
    continue;
  }
  if (!currentItem) fail(`无法归属的内容：${trimmed}`);
  currentItem.contentLines.push(sourceLine.replace(/^\t+/, match => '  '.repeat(match.length)));
}
finishItem();

for (const expected of SUBJECTS) {
  if (!subjects.some(subject => subject.key === expected.key)) fail(`缺少学科：${expected.label}`);
}
const expectedCounts = { calculus: 7, 'linear-algebra': 6, 'probability-statistics': 9, applications: 1 };
for (const [subject, expected] of Object.entries(expectedCounts)) {
  const actual = items.filter(item => item.subject === subject).length;
  if (actual !== expected) fail(`${subject}解析得到${actual}条，预期${expected}条`);
}
if (items.length !== 23) fail(`解析得到${items.length}条，预期23条`);

const outputItems = items.map((item, index) => ({
  id: index + 1,
  stableId: `MATH-${String(index + 1).padStart(3, '0')}`,
  uid: `math-source-${index + 1}`,
  title: item.title,
  content: item.content,
  subject: item.subject,
  chapter: item.chapter,
}));
const payload = {
  metadata: {
    title: '数学基础知识点',
    version: 'math_basics_23_sections_v3',
    record_count: outputItems.length,
    presentation: 'four_subjects_numbered_single_item',
    source_note: '按用户提供的桌面“数学.txt”原文结构同步；每个编号标题为一页，括号分点保留在同一页。',
    subjects,
  },
  items: outputItems,
};

fs.mkdirSync(sourceDir, { recursive: true });
fs.writeFileSync(path.join(sourceDir, '数学.txt'), raw.endsWith('\n') ? raw : `${raw}\n`, 'utf8');
const markdown = subjects.map(subject => {
  const body = outputItems.filter(item => item.subject === subject.key).map((item, index) => (
    `## ${index + 1}、${item.title}\n\n${item.content}`
  )).join('\n\n');
  return `# ${subject.label}\n\n${body}`;
}).join('\n\n');
fs.writeFileSync(path.join(sourceDir, '数学.md'), `${markdown}\n`, 'utf8');
fs.writeFileSync(path.join(siteRoot, 'data', 'math-basics.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

console.log(JSON.stringify({
  source: inputPath,
  subjects: subjects.map(subject => ({ label: subject.label, items: outputItems.filter(item => item.subject === subject.key).length })),
  totalItems: outputItems.length,
}, null, 2));
