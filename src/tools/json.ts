export type JsonIndent = '2' | '4' | 'tab';

export interface JsonStats {
  type: string;
  keys: number;
  depth: number;
  bytes: number;
}

export type JsonResult =
  | {
      ok: true;
      output: string;
      stats: JsonStats;
    }
  | {
      ok: false;
      error: string;
      line?: number;
      column?: number;
    };

export type TsResult =
  | {
      ok: true;
      output: string;
    }
  | {
      ok: false;
      error: string;
      line?: number;
      column?: number;
    };

function offsetToLineColumn(
  input: string,
  offset: number,
): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(offset, input.length));
  const prefix = input.slice(0, clamped);
  const lines = prefix.split('\n');
  return {
    line: lines.length,
    column: (lines.at(-1)?.length ?? 0) + 1,
  };
}

export function extractJsonError(
  err: unknown,
  input: string,
): { error: string; line?: number; column?: number } {
  const message = err instanceof Error ? err.message : String(err);
  const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineColMatch) {
    return {
      error: message,
      line: Number(lineColMatch[1]),
      column: Number(lineColMatch[2]),
    };
  }
  const posMatch = message.match(/position\s+(\d+)/i);
  if (posMatch) {
    const { line, column } = offsetToLineColumn(input, Number(posMatch[1]));
    return { error: message, line, column };
  }
  return { error: message };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonKeys);
  if (!isPlainObject(value)) return value;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
    sorted[key] = sortJsonKeys(value[key]);
  }
  return sorted;
}

export function analyzeJsonValue(value: unknown, rawOutput: string): JsonStats {
  let keys = 0;
  let maxDepth = 0;

  const walk = (node: unknown, depth: number) => {
    if (Array.isArray(node)) {
      if (depth > maxDepth) maxDepth = depth;
      for (const item of node) walk(item, depth + 1);
      return;
    }
    if (isPlainObject(node)) {
      if (depth > maxDepth) maxDepth = depth;
      const entries = Object.entries(node);
      keys += entries.length;
      for (const [, child] of entries) walk(child, depth + 1);
    }
  };

  walk(value, 1);

  const type = Array.isArray(value)
    ? `Array(${value.length})`
    : value === null
      ? 'null'
      : typeof value;

  return {
    type,
    keys,
    depth: maxDepth,
    bytes: new TextEncoder().encode(rawOutput).length,
  };
}

function indentUnit(indent: JsonIndent): string | number {
  if (indent === 'tab') return '\t';
  return Number(indent);
}

export function formatJson(
  input: string,
  options: { indent?: JsonIndent; sortKeys?: boolean } = {},
): JsonResult {
  if (!input.trim()) {
    return { ok: false, error: '请输入 JSON 内容' };
  }
  try {
    const parsed: unknown = JSON.parse(input);
    const normalized = options.sortKeys ? sortJsonKeys(parsed) : parsed;
    const output = JSON.stringify(
      normalized,
      null,
      indentUnit(options.indent ?? '2'),
    );
    return {
      ok: true,
      output,
      stats: analyzeJsonValue(normalized, output),
    };
  } catch (err) {
    return { ok: false, ...extractJsonError(err, input) };
  }
}

export function minifyJson(input: string): JsonResult {
  if (!input.trim()) {
    return { ok: false, error: '请输入 JSON 内容' };
  }
  try {
    const parsed: unknown = JSON.parse(input);
    const output = JSON.stringify(parsed);
    return {
      ok: true,
      output,
      stats: analyzeJsonValue(parsed, output),
    };
  } catch (err) {
    return { ok: false, ...extractJsonError(err, input) };
  }
}

export function escapeJsonString(input: string): string {
  return JSON.stringify(input);
}

export function unescapeJsonString(
  input: string,
): { ok: true; output: string } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { ok: true, output: '' };

  try {
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string') return { ok: true, output: parsed };
    }
    const wrapped = `"${trimmed.replace(/(?<!\\)"/g, '\\"')}"`;
    const parsed: unknown = JSON.parse(wrapped);
    if (typeof parsed === 'string') return { ok: true, output: parsed };
    return { ok: false, error: '无法反转义为字符串' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '反转义失败',
    };
  }
}

function toPascalCase(raw: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  if (!cleaned) return 'Item';
  return /^[0-9]/.test(cleaned) ? `N${cleaned}` : cleaned;
}

function formatPropertyKey(key: string): string {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(key) ? key : JSON.stringify(key);
}

export function jsonToTypeScript(input: string, rootName = 'Root'): TsResult {
  if (!input.trim()) {
    return { ok: false, error: '请输入 JSON 内容' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    return { ok: false, ...extractJsonError(err, input) };
  }

  const rootTitle = toPascalCase(rootName || 'Root');
  const declarations: string[] = [];
  const usedNames = new Set<string>();

  const reserveName = (candidate: string): string => {
    let name = candidate;
    let index = 2;
    while (usedNames.has(name)) {
      name = `${candidate}${index}`;
      index += 1;
    }
    usedNames.add(name);
    return name;
  };

  const mergeUnionTypes = (types: string[]): string => {
    const unique = [...new Set(types)].sort((a, b) => {
      if (a === 'null') return 1;
      if (b === 'null') return -1;
      return a.localeCompare(b);
    });
    if (unique.length === 0) return 'unknown';
    return unique.join(' | ');
  };

  const inferObject = (
    objects: Record<string, unknown>[],
    preferredName: string,
  ): string => {
    const interfaceName = reserveName(preferredName);
    const keySet = new Set<string>();
    for (const obj of objects) {
      for (const key of Object.keys(obj)) keySet.add(key);
    }

    const lines: string[] = [`export interface ${interfaceName} {`];
    for (const key of keySet) {
      let missing = false;
      const values: unknown[] = [];
      for (const obj of objects) {
        if (Object.hasOwn(obj, key)) values.push(obj[key]);
        else missing = true;
      }
      const fieldTypes = values.map((val) =>
        inferType(val, `${interfaceName}${toPascalCase(key)}`),
      );
      const typeExpr = mergeUnionTypes(fieldTypes);
      lines.push(
        `  ${formatPropertyKey(key)}${missing ? '?' : ''}: ${typeExpr};`,
      );
    }
    lines.push('}');
    declarations.push(lines.join('\n'));
    return interfaceName;
  };

  const inferType = (value: unknown, hint: string): string => {
    if (value === null) return 'null';
    if (typeof value === 'string') return 'string';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';

    if (Array.isArray(value)) {
      if (value.length === 0) return 'unknown[]';
      const objects = value.filter(isPlainObject);
      const nonObjects = value.filter((item) => !isPlainObject(item));
      const itemTypes: string[] = [];

      if (objects.length > 0) {
        itemTypes.push(inferObject(objects, `${hint}Item`));
      }
      for (const item of nonObjects) {
        itemTypes.push(inferType(item, `${hint}Item`));
      }
      const merged = mergeUnionTypes(itemTypes);
      return merged.includes(' | ') ? `(${merged})[]` : `${merged}[]`;
    }

    if (isPlainObject(value)) {
      return inferObject([value], hint);
    }

    return 'unknown';
  };

  if (isPlainObject(parsed)) {
    inferObject([parsed], rootTitle);
  } else {
    const rootType = inferType(parsed, rootTitle);
    declarations.push(`export type ${rootTitle} = ${rootType};`);
  }

  return {
    ok: true,
    output: declarations.reverse().join('\n\n'),
  };
}
