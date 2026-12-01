#!/usr/bin/env node
/**
 * Concatenate docs/changes/*.md in task-id order into docs/PROJECT-LOG.md.
 *
 * - Each `## Progress` section is emitted per task file.
 * - Each `### <title>` decision block is renumbered sequentially as D-001, D-002, ...
 *   (decisions never carry their own numbers in the source notes).
 * - Prints the number of progress entries and decisions.
 *
 * The README.md in docs/changes is the convention document and is not a task note,
 * so it is skipped.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { resolve, extname } from 'node:path';

const changesDir = resolve('docs/changes');
const outputPath = resolve('docs/PROJECT-LOG.md');

function taskSortKey(name) {
  const match = name.match(/^T-(\d+)([a-z]?)/i);
  if (!match) return { num: Number.MAX_SAFE_INTEGER, suffix: name.toLowerCase() };
  return { num: parseInt(match[1], 10), suffix: (match[2] || '').toLowerCase() };
}

function compareTaskIds(a, b) {
  const ka = taskSortKey(a);
  const kb = taskSortKey(b);
  if (ka.num !== kb.num) return ka.num - kb.num;
  return ka.suffix.localeCompare(kb.suffix);
}

const files = readdirSync(changesDir)
  .filter((f) => extname(f) === '.md' && f.toLowerCase() !== 'readme.md')
  .sort(compareTaskIds);

let decisionCounter = 0;
let progressEntryCount = 0;
const outputLines = [
  '# Project Log',
  '',
  '> Auto-generated from `docs/changes/*.md` by `npm run docs:log`. Do not edit directly.',
  '> Progress entries and decisions are reproduced from the per-task change notes;',
  '> decision numbers are assigned here automatically (D-001, D-002, ...).',
  '',
];

for (const file of files) {
  const content = readFileSync(resolve(changesDir, file), 'utf8');
  const taskId = file.replace(/\.md$/, '');

  // Split the note into `## Section` blocks.
  const sections = {};
  let current = null;
  let buffer = [];
  for (const line of content.split('\n')) {
    const header = line.match(/^##\s+(.+?)\s*$/);
    if (header) {
      if (current) sections[current] = buffer.join('\n').trim();
      current = header[1];
      buffer = [];
    } else {
      buffer.push(line);
    }
  }
  if (current) sections[current] = buffer.join('\n').trim();

  // Progress entries are bolded blocks: `**2026-11-03** — Agent` (the earliest
  // context row uses `**—** — —`). Split on a leading `**...** —` marker.
  const progress = sections['Progress'];
  if (progress) {
    const entries = progress.split(/\n(?=\*\*[^\n]*\*\*\s+—)/).filter((b) => b.trim());
    if (entries.length > 0) {
      progressEntryCount += entries.length;
      outputLines.push(`## ${taskId} — Progress`);
      outputLines.push('');
      for (const entry of entries) {
        outputLines.push(entry.trim());
        outputLines.push('');
      }
    }
  }

  // Decisions are `### <title>` blocks inside the Decisions section.
  const decisions = sections['Decisions'];
  if (decisions) {
    const blocks = decisions.split(/\n(?=###\s)/).filter((b) => b.trim().startsWith('###'));
    for (const block of blocks) {
      decisionCounter++;
      const decisionNum = `D-${String(decisionCounter).padStart(3, '0')}`;
      const body = block.replace(/^###\s+.*\n?/, '').trim();
      const titleMatch = block.match(/^###\s+(.*)$/m);
      const title = titleMatch ? titleMatch[1].trim() : 'Decision';
      outputLines.push(`### ${decisionNum} — ${title} (${taskId})`);
      outputLines.push('');
      outputLines.push(body);
      outputLines.push('');
    }
  }

  const tests = sections['Tests'];
  if (tests) {
    outputLines.push(`## ${taskId} — Tests`);
    outputLines.push('');
    outputLines.push(tests);
    outputLines.push('');
  }

  const limitations = sections['Limitations'];
  if (limitations) {
    outputLines.push(`## ${taskId} — Limitations`);
    outputLines.push('');
    outputLines.push(limitations);
    outputLines.push('');
  }
}

writeFileSync(outputPath, outputLines.join('\n') + '\n');

console.log(`Progress entries: ${progressEntryCount}`);
console.log(`Decisions: ${decisionCounter}`);
console.log(`Written to ${outputPath}`);