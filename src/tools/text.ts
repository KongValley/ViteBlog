export interface DiffLine {
  type: 'same' | 'add' | 'del';
  oldLine?: number;
  newLine?: number;
  text: string;
}

export interface DiffResult {
  lines: DiffLine[];
  added: number;
  removed: number;
  unchanged: number;
}

export function diffLines(
  leftText: string,
  rightText: string,
  options: { ignoreWhitespace?: boolean; ignoreCase?: boolean } = {},
): DiffResult {
  const left =
    leftText === '' ? [] : leftText.replace(/\r\n/g, '\n').split('\n');
  const right =
    rightText === '' ? [] : rightText.replace(/\r\n/g, '\n').split('\n');

  const norm = (line: string) => {
    let value = line;
    if (options.ignoreWhitespace) value = value.trim().replace(/\s+/g, ' ');
    if (options.ignoreCase) value = value.toLowerCase();
    return value;
  };

  const leftNorm = left.map(norm);
  const rightNorm = right.map(norm);

  let prefix = 0;
  while (
    prefix < leftNorm.length &&
    prefix < rightNorm.length &&
    leftNorm[prefix] === rightNorm[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < leftNorm.length - prefix &&
    suffix < rightNorm.length - prefix &&
    leftNorm[leftNorm.length - 1 - suffix] ===
      rightNorm[rightNorm.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const midLeft = leftNorm.slice(prefix, leftNorm.length - suffix);
  const midRight = rightNorm.slice(prefix, rightNorm.length - suffix);
  const m = midLeft.length;
  const n = midRight.length;

  // 若中间差异极大，降级为顺序比对以免浏览器构建超大 DP 矩阵
  const lines: DiffLine[] = [];
  for (let i = 0; i < prefix; i += 1) {
    lines.push({
      type: 'same',
      oldLine: i + 1,
      newLine: i + 1,
      text: left[i],
    });
  }

  if (m * n > 250000) {
    for (let i = 0; i < m; i += 1) {
      lines.push({
        type: 'del',
        oldLine: prefix + i + 1,
        text: left[prefix + i],
      });
    }
    for (let j = 0; j < n; j += 1) {
      lines.push({
        type: 'add',
        newLine: prefix + j + 1,
        text: right[prefix + j],
      });
    }
  } else {
    const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (midLeft[i] === midRight[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midLeft[i] === midRight[j]) {
        lines.push({
          type: 'same',
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
          text: left[prefix + i],
        });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        lines.push({
          type: 'del',
          oldLine: prefix + i + 1,
          text: left[prefix + i],
        });
        i += 1;
      } else {
        lines.push({
          type: 'add',
          newLine: prefix + j + 1,
          text: right[prefix + j],
        });
        j += 1;
      }
    }
    while (i < m) {
      lines.push({
        type: 'del',
        oldLine: prefix + i + 1,
        text: left[prefix + i],
      });
      i += 1;
    }
    while (j < n) {
      lines.push({
        type: 'add',
        newLine: prefix + j + 1,
        text: right[prefix + j],
      });
      j += 1;
    }
  }

  for (let k = 0; k < suffix; k += 1) {
    const oldIdx = left.length - suffix + k;
    const newIdx = right.length - suffix + k;
    lines.push({
      type: 'same',
      oldLine: oldIdx + 1,
      newLine: newIdx + 1,
      text: left[oldIdx],
    });
  }

  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const line of lines) {
    if (line.type === 'add') added += 1;
    else if (line.type === 'del') removed += 1;
    else unchanged += 1;
  }

  return { lines, added, removed, unchanged };
}

export function splitIdentifierWords(input: string): string[] {
  const spaced = input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9\u4e00-\u9fff]+/g, ' ');
  return spaced.trim().split(/\s+/).filter(Boolean);
}

export interface CaseConversions {
  camelCase: string;
  pascalCase: string;
  snakeCase: string;
  screamingSnakeCase: string;
  kebabCase: string;
  dotCase: string;
  titleCase: string;
  pathCase: string;
}

const capitalize = (word: string) =>
  word ? word[0].toUpperCase() + word.slice(1).toLowerCase() : '';

export function convertCases(input: string): CaseConversions {
  const words = splitIdentifierWords(input);
  if (words.length === 0) {
    return {
      camelCase: '',
      pascalCase: '',
      snakeCase: '',
      screamingSnakeCase: '',
      kebabCase: '',
      dotCase: '',
      titleCase: '',
      pathCase: '',
    };
  }
  const lower = words.map((w) => w.toLowerCase());
  return {
    camelCase:
      lower[0] +
      lower
        .slice(1)
        .map((w) => capitalize(w))
        .join(''),
    pascalCase: lower.map(capitalize).join(''),
    snakeCase: lower.join('_'),
    screamingSnakeCase: lower.map((w) => w.toUpperCase()).join('_'),
    kebabCase: lower.join('-'),
    dotCase: lower.join('.'),
    titleCase: lower.map(capitalize).join(' '),
    pathCase: lower.join('/'),
  };
}

export interface TextStats {
  chars: number;
  charsNoSpace: number;
  bytes: number;
  lines: number;
  cjk: number;
  words: number;
}

export function analyzeText(input: string): TextStats {
  const bytes = new TextEncoder().encode(input).length;
  const lines = input === '' ? 0 : input.split(/\r\n|\r|\n/).length;
  const cjk = (input.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const words = (input.match(/[\u4e00-\u9fff]|[A-Za-z0-9_]+/g) ?? []).length;
  return {
    chars: input.length,
    charsNoSpace: input.replace(/\s/g, '').length,
    bytes,
    lines,
    cjk,
    words,
  };
}

export type LineTransformAction =
  | 'dedupe'
  | 'sort-asc'
  | 'sort-desc'
  | 'trim'
  | 'remove-empty'
  | 'reverse';

export function transformLines(
  input: string,
  action: LineTransformAction,
): string {
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  switch (action) {
    case 'dedupe':
      return [...new Set(lines)].join('\n');
    case 'sort-asc':
      return [...lines]
        .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
        .join('\n');
    case 'sort-desc':
      return [...lines]
        .sort((a, b) => b.localeCompare(a, 'zh-Hans-CN'))
        .join('\n');
    case 'trim':
      return lines.map((line) => line.trim()).join('\n');
    case 'remove-empty':
      return lines.filter((line) => line.trim() !== '').join('\n');
    case 'reverse':
      return [...lines].reverse().join('\n');
  }
}
