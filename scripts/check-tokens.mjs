import fs from 'node:fs';
import path from 'node:path';

const HEX_COLOR = /#[0-9a-fA-F]{3,8}\b/g;
const PX_FONT_SIZE = /font-size\s*:\s*[\d.]+px/gi;
const ARBITRARY_LITERAL = /\b(?:p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|w|h|min-w|min-h|max-w|max-h|gap|text|bg|border|rounded|shadow)-\[(?!var\(--)[^\]]+\]/g;
const RAW_BORDER_RADIUS = /border-radius\s*:(?!\s*(?:0\b|var\(--))\s*[\d.]+(?:px|rem|em|%)/gi;
const RAW_BOX_SHADOW = /box-shadow\s*:(?!\s*(?:none\b|var\(--))\s*[^;]+/gi;

const RULES = [
  { name: 'hex colour', regex: HEX_COLOR },
  { name: 'pixel font-size', regex: PX_FONT_SIZE },
  { name: 'raw border-radius', regex: RAW_BORDER_RADIUS },
  { name: 'raw box-shadow', regex: RAW_BOX_SHADOW },
  { name: 'Tailwind arbitrary literal', regex: ARBITRARY_LITERAL },
];

export function checkFileContent(filePath, content) {
  const violations = [];
  const lines = content.split(/\r?\n/);

  lines.forEach((line, index) => {
    for (const rule of RULES) {
      rule.regex.lastIndex = 0;
      const match = rule.regex.exec(line);
      if (match) {
        violations.push({
          file: filePath,
          line: index + 1,
          rule: rule.name,
          match: match[0],
        });
      }
    }
  });

  return violations;
}

function collectFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (/\.(css|ts|tsx)$/.test(entry.name)) {
      if (entry.name === 'tokens.css') continue;
      if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')) continue;
      out.push(full);
    }
  }
  return out;
}

const targetDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve('apps/web/src');

const files = collectFiles(targetDir);
const allViolations = [];

for (const file of files) {
  const content = fs.readFileSync(file, 'utf8');
  allViolations.push(...checkFileContent(path.relative(process.cwd(), file), content));
}

if (allViolations.length > 0) {
  console.error('Design token check failed:');
  for (const v of allViolations) {
    console.error(`  ${v.file}:${v.line} [${v.rule}] -> ${v.match}`);
  }
  process.exit(1);
}

console.log(`Design token check passed (${files.length} files scanned).`);
