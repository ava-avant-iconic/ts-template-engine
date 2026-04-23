/**
 * ts-template-engine — Lightweight type-safe template string engine for TypeScript
 *
 * Features: variable interpolation, nested paths, custom formatters,
 * conditional blocks, pluralization, zero dependencies.
 *
 * @packageDocumentation
 */

// ─── Types ────────────────────────────────────────────────────────────

/** A formatter function receives a value and optional args, returns a string. */
export type FormatterFn = (value: unknown, ...args: string[]) => string;

/** Built-in formatter names. */
export type BuiltinFormatter = 'upper' | 'lower' | 'capitalize' | 'trim' | 'json' | 'default';

/** Options for constructing a TemplateEngine instance. */
export interface TemplateEngineOptions {
  /** Opening delimiter (default: `{{`) */
  openTag?: string;
  /** Closing delimiter (default: `}}`) */
  closeTag?: string;
  /** Whether to auto-escape HTML entities in interpolated values (default: false) */
  escapeHtml?: boolean;
}

/** A pre-compiled template that can be rendered efficiently multiple times. */
export interface CompiledTemplate {
  /** Render the compiled template with the given data context. */
  render(data: Record<string, unknown>): string;
  /** The original template source string. */
  source: string;
}

// ─── Internal AST Node Types ──────────────────────────────────────────

type AstNode =
  | { type: 'text'; value: string }
  | { type: 'interpolation'; path: string; formatters: FormatterCall[] }
  | { type: 'conditional'; variable: string; truthy: AstNode[]; falsy: AstNode[] }
  | { type: 'plural'; variable: string; singular: string; plural: string };

interface FormatterCall {
  name: string;
  args: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(str: string): string {
  return str.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch] ?? ch);
}

function resolvePath(obj: Record<string, unknown>, path: string): unknown {
  const keys = path.split('.');
  let current: unknown = obj;
  for (const key of keys) {
    if (current === null || current === undefined) return undefined;
    if (typeof current === 'object') {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return current;
}

function stringify(value: unknown): string {
  if (value === null) return '';
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

// ─── Builtin Formatters ───────────────────────────────────────────────

const BUILTIN_FORMATTERS: Record<string, FormatterFn> = {
  upper: (v) => stringify(v).toUpperCase(),
  lower: (v) => stringify(v).toLowerCase(),
  capitalize: (v) => {
    const s = stringify(v);
    return s.length > 0 ? s[0].toUpperCase() + s.slice(1) : '';
  },
  trim: (v) => stringify(v).trim(),
  json: (v) => JSON.stringify(v),
  default: (v, ...args) => (v === null || v === undefined || v === '' ? (args[0] ?? '') : stringify(v)),
};

// ─── Parser ───────────────────────────────────────────────────────────

function parseFormatters(raw: string): { path: string; formatters: FormatterCall[] } {
  const parts = raw.split('|').map((p) => p.trim());
  const path = parts[0];
  const formatters: FormatterCall[] = [];

  for (let i = 1; i < parts.length; i++) {
    const match = parts[i].match(/^(\w+)(?::(.+))?$/);
    if (match) {
      formatters.push({
        name: match[1],
        args: match[2] ? match[2].split(',').map((a) => a.trim()) : [],
      });
    }
  }

  return { path, formatters };
}

function parse(
  template: string,
  openTag: string,
  closeTag: string,
): AstNode[] {
  const nodes: AstNode[] = [];
  const openEscaped = openTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const closeEscaped = closeTag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(
    `${openEscaped}(#if:\\s*[\\w.]+|/if|#p:\\s*[\\w.]+\\s*\\|[^}]+|[^#}][^}]*?)${closeEscaped}`,
    'g',
  );

  let lastIndex = 0;
  const match = template.matchAll(regex);
  const conditionalStack: Array<{ nodes: AstNode[]; variable: string; inElse: boolean; falsy: AstNode[] }> = [];

  for (const m of match) {
    const fullMatch = m[0];
    const content = m[1];
    const startIndex = m.index ?? 0;

    // Capture preceding text
    if (startIndex > lastIndex) {
      const text = template.slice(lastIndex, startIndex);
      if (text) {
        const target = conditionalStack.length > 0
          ? (conditionalStack[conditionalStack.length - 1].inElse
            ? conditionalStack[conditionalStack.length - 1].falsy
            : conditionalStack[conditionalStack.length - 1].nodes)
          : nodes;
        target.push({ type: 'text', value: text });
      }
    }
    lastIndex = startIndex + fullMatch.length;

    const trimmed = content.trim();

    // Conditional open: {{#if:variable}}
    if (trimmed.startsWith('#if:')) {
      const variable = trimmed.slice(4).trim();
      const condNodes: AstNode[] = [];
      conditionalStack.push({ nodes: condNodes, variable, inElse: false, falsy: [] });
      continue;
    }

    // Conditional close: {{/if}}
    if (trimmed === '/if') {
      const ctx = conditionalStack.pop();
      if (ctx) {
        const condNode: AstNode = {
          type: 'conditional',
          variable: ctx.variable,
          truthy: ctx.nodes,
          falsy: ctx.falsy,
        };
        const target = conditionalStack.length > 0
          ? (conditionalStack[conditionalStack.length - 1].inElse
            ? conditionalStack[conditionalStack.length - 1].falsy
            : conditionalStack[conditionalStack.length - 1].nodes)
          : nodes;
        target.push(condNode);
      }
      continue;
    }

    // Plural helper: {{#p:count|singular|plural}}
    if (trimmed.startsWith('#p:')) {
      const rest = trimmed.slice(3).trim();
      const pipeParts = rest.split('|').map((p) => p.trim());
      const variable = pipeParts[0];
      const singular = pipeParts[1] ?? '';
      const plural = pipeParts[2] ?? '';
      const target = conditionalStack.length > 0
        ? (conditionalStack[conditionalStack.length - 1].inElse
          ? conditionalStack[conditionalStack.length - 1].falsy
          : conditionalStack[conditionalStack.length - 1].nodes)
        : nodes;
      target.push({ type: 'plural', variable, singular, plural });
      continue;
    }

    // Regular interpolation with optional formatters
    const { path, formatters } = parseFormatters(trimmed);
    const node: AstNode = { type: 'interpolation', path, formatters };
    const target = conditionalStack.length > 0
      ? (conditionalStack[conditionalStack.length - 1].inElse
        ? conditionalStack[conditionalStack.length - 1].falsy
        : conditionalStack[conditionalStack.length - 1].nodes)
      : nodes;
    target.push(node);
  }

  // Remaining text
  if (lastIndex < template.length) {
    const text = template.slice(lastIndex);
    if (text) {
      const target = conditionalStack.length > 0
        ? (conditionalStack[conditionalStack.length - 1].inElse
          ? conditionalStack[conditionalStack.length - 1].falsy
          : conditionalStack[conditionalStack.length - 1].nodes)
        : nodes;
      target.push({ type: 'text', value: text });
    }
  }

  return nodes;
}

// ─── Renderer ─────────────────────────────────────────────────────────

function renderNodes(
  nodes: AstNode[],
  data: Record<string, unknown>,
  formatters: Map<string, FormatterFn>,
  escape: boolean,
): string {
  let result = '';
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        result += node.value;
        break;

      case 'interpolation': {
        let value = resolvePath(data, node.path);
        for (const fmt of node.formatters) {
          const fn = formatters.get(fmt.name);
          if (fn) {
            value = fn(value, ...fmt.args);
          }
        }
        let str = stringify(value);
        if (escape) str = escapeHtml(str);
        result += str;
        break;
      }

      case 'conditional': {
        const condValue = resolvePath(data, node.variable);
        const isTruthy = condValue !== null && condValue !== undefined && condValue !== false && condValue !== 0 && condValue !== '';
        if (isTruthy) {
          result += renderNodes(node.truthy, data, formatters, escape);
        } else {
          result += renderNodes(node.falsy, data, formatters, escape);
        }
        break;
      }

      case 'plural': {
        const count = Number(resolvePath(data, node.variable) ?? 0);
        result += count === 1 ? node.singular : node.plural;
        break;
      }
    }
  }
  return result;
}

// ─── TemplateEngine Class ─────────────────────────────────────────────

/**
 * Main template engine class. Parse, compile, and render type-safe templates.
 *
 * @example
 * ```typescript
 * const engine = new TemplateEngine();
 * engine.render('Hello, {{name}}!', { name: 'World' });
 * // → "Hello, World!"
 * ```
 */
export class TemplateEngine {
  private readonly openTag: string;
  private readonly closeTag: string;
  private readonly escapeHtml: boolean;
  private readonly formatters: Map<string, FormatterFn> = new Map();

  constructor(options: TemplateEngineOptions = {}) {
    this.openTag = options.openTag ?? '{{';
    this.closeTag = options.closeTag ?? '}}';
    this.escapeHtml = options.escapeHtml ?? false;

    // Register built-in formatters
    for (const [name, fn] of Object.entries(BUILTIN_FORMATTERS)) {
      this.formatters.set(name, fn);
    }
  }

  /**
   * Register a custom formatter function.
   *
   * @param name - The formatter name (used after `|` in templates)
   * @param fn - The formatter function
   *
   * @example
   * ```typescript
   * engine.registerFormatter('reverse', (v) => stringify(v).split('').reverse().join(''));
   * engine.render('{{name | reverse}}', { name: 'hello' }); // → "olleh"
   * ```
   */
  registerFormatter(name: string, fn: FormatterFn): void {
    this.formatters.set(name, fn);
  }

  /**
   * Render a template string with the given data context.
   *
   * @param template - The template string to render
   * @param data - Key-value data to interpolate
   * @returns The rendered string
   */
  render(template: string, data: Record<string, unknown>): string {
    const ast = parse(template, this.openTag, this.closeTag);
    return renderNodes(ast, data, this.formatters, this.escapeHtml);
  }

  /**
   * Pre-compile a template for efficient repeated rendering.
   *
   * @param template - The template string to compile
   * @returns A CompiledTemplate with a `render()` method
   */
  compile(template: string): CompiledTemplate {
    const ast = parse(template, this.openTag, this.closeTag);
    return {
      source: template,
      render: (data: Record<string, unknown>) =>
        renderNodes(ast, data, this.formatters, this.escapeHtml),
    };
  }

  /**
   * Check if a formatter with the given name is registered.
   */
  hasFormatter(name: string): boolean {
    return this.formatters.has(name);
  }

  /**
   * Remove a formatter by name.
   */
  removeFormatter(name: string): boolean {
    return this.formatters.delete(name);
  }

  /**
   * List all registered formatter names.
   */
  listFormatters(): string[] {
    return Array.from(this.formatters.keys());
  }
}
