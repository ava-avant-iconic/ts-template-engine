import { TemplateEngine } from './index';

describe('TemplateEngine', () => {
  let engine: TemplateEngine;

  beforeEach(() => {
    engine = new TemplateEngine();
  });

  // ── Basic Interpolation ───────────────────────────────────────────

  describe('basic interpolation', () => {
    it('replaces a single variable', () => {
      expect(engine.render('Hello, {{name}}!', { name: 'World' })).toBe('Hello, World!');
    });

    it('replaces multiple variables', () => {
      expect(
        engine.render('{{greeting}}, {{name}}!', { greeting: 'Hi', name: 'AVA' }),
      ).toBe('Hi, AVA!');
    });

    it('handles missing variables gracefully (empty string)', () => {
      expect(engine.render('Hello, {{name}}!', {})).toBe('Hello, !');
    });

    it('handles null values', () => {
      expect(engine.render('Value: {{x}}', { x: null })).toBe('Value: ');
    });

    it('handles undefined values', () => {
      expect(engine.render('Value: {{x}}', { x: undefined })).toBe('Value: ');
    });

    it('stringifies numbers', () => {
      expect(engine.render('Count: {{count}}', { count: 42 })).toBe('Count: 42');
    });

    it('stringifies booleans', () => {
      expect(engine.render('Active: {{active}}', { active: true })).toBe('Active: true');
    });

    it('stringifies objects as JSON', () => {
      expect(engine.render('Data: {{obj}}', { obj: { a: 1 } })).toBe('Data: {"a":1}');
    });

    it('returns empty string for empty template', () => {
      expect(engine.render('', {})).toBe('');
    });

    it('returns plain text unchanged', () => {
      expect(engine.render('no variables here', {})).toBe('no variables here');
    });
  });

  // ── Nested Path Access ────────────────────────────────────────────

  describe('nested path access', () => {
    it('accesses nested properties', () => {
      expect(
        engine.render('{{user.name}} lives in {{user.city}}', {
          user: { name: 'Marc', city: 'Berlin' },
        }),
      ).toBe('Marc lives in Berlin');
    });

    it('accesses deeply nested properties', () => {
      expect(
        engine.render('{{a.b.c}}', { a: { b: { c: 'deep' } } }),
      ).toBe('deep');
    });

    it('returns empty for missing nested paths', () => {
      expect(engine.render('{{a.b.c}}', { a: {} })).toBe('');
    });

    it('returns empty when intermediate is null', () => {
      expect(engine.render('{{a.b.c}}', { a: { b: null } })).toBe('');
    });
  });

  // ── Custom Formatters ─────────────────────────────────────────────

  describe('formatters', () => {
    it('applies upper formatter', () => {
      expect(engine.render('{{name | upper}}', { name: 'ava' })).toBe('AVA');
    });

    it('applies lower formatter', () => {
      expect(engine.render('{{name | lower}}', { name: 'AVA' })).toBe('ava');
    });

    it('applies capitalize formatter', () => {
      expect(engine.render('{{name | capitalize}}', { name: 'hello' })).toBe('Hello');
    });

    it('applies trim formatter', () => {
      expect(engine.render('{{name | trim}}', { name: '  hello  ' })).toBe('hello');
    });

    it('applies json formatter', () => {
      expect(engine.render('{{val | json}}', { val: [1, 2] })).toBe('[1,2]');
    });

    it('applies default formatter when value is missing', () => {
      expect(engine.render('{{name | default:Guest}}', {})).toBe('Guest');
    });

    it('default formatter keeps existing value', () => {
      expect(engine.render('{{name | default:Guest}}', { name: 'Marc' })).toBe('Marc');
    });

    it('chains multiple formatters', () => {
      expect(
        engine.render('{{name | trim | upper}}', { name: '  ava  ' }),
      ).toBe('AVA');
    });

    it('passes formatter arguments', () => {
      engine.registerFormatter('prefix', (v, ...args) => `${args[0] ?? ''}${stringify(v)}`);
      // need to import stringify — use the index export
      expect(engine.render('{{name | prefix:Hello}}', { name: 'World' })).toBe('HelloWorld');
    });

    it('registers and uses custom formatter', () => {
      engine.registerFormatter('exclaim', (v) => `${stringify(v)}!`);
      expect(engine.render('{{msg | exclaim}}', { msg: 'Hi' })).toBe('Hi!');
    });

    it('hasFormatter checks', () => {
      expect(engine.hasFormatter('upper')).toBe(true);
      expect(engine.hasFormatter('nonexistent')).toBe(false);
    });

    it('removeFormatter works', () => {
      expect(engine.removeFormatter('upper')).toBe(true);
      expect(engine.hasFormatter('upper')).toBe(false);
    });

    it('listFormatters returns all names', () => {
      const names = engine.listFormatters();
      expect(names).toContain('upper');
      expect(names).toContain('lower');
      expect(names.length).toBeGreaterThanOrEqual(6);
    });
  });

  // ── Conditional Blocks ────────────────────────────────────────────

  describe('conditional blocks', () => {
    it('renders truthy block when variable is truthy', () => {
      expect(
        engine.render('{{#if:admin}}Welcome, admin!{{/if}}', { admin: true }),
      ).toBe('Welcome, admin!');
    });

    it('renders empty when variable is falsy and no else block', () => {
      expect(
        engine.render('{{#if:admin}}Welcome, admin!{{/if}}', { admin: false }),
      ).toBe('');
    });

    it('renders falsy block when variable is falsy', () => {
      expect(
        engine.render('{{#if:active}}Online{{/if}}', { active: false }),
      ).toBe('');
    });

    it('treats non-empty string as truthy', () => {
      expect(
        engine.render('{{#if:name}}Has name{{/if}}', { name: 'Marc' }),
      ).toBe('Has name');
    });

    it('treats empty string as falsy', () => {
      expect(
        engine.render('{{#if:name}}Has name{{/if}}', { name: '' }),
      ).toBe('');
    });

    it('treats 0 as falsy', () => {
      expect(
        engine.render('{{#if:count}}Has items{{/if}}', { count: 0 }),
      ).toBe('');
    });

    it('treats non-zero number as truthy', () => {
      expect(
        engine.render('{{#if:count}}Has items{{/if}}', { count: 5 }),
      ).toBe('Has items');
    });

    it('works with nested paths in conditional', () => {
      expect(
        engine.render('{{#if:user.admin}}Admin{{/if}}', {
          user: { admin: true },
        }),
      ).toBe('Admin');
    });
  });

  // ── Plural Helper ─────────────────────────────────────────────────

  describe('plural helper', () => {
    it('uses singular for count 1', () => {
      expect(
        engine.render('{{count}} item{{#p:count||s}}', { count: 1 }),
      ).toBe('1 item');
    });

    it('uses plural for count 0', () => {
      expect(
        engine.render('{{count}} item{{#p:count||s}}', { count: 0 }),
      ).toBe('0 items');
    });

    it('uses plural for count > 1', () => {
      expect(
        engine.render('{{count}} item{{#p:count||s}}', { count: 5 }),
      ).toBe('5 items');
    });
  });

  // ── HTML Escaping ──────────────────────────────────────────────────

  describe('HTML escaping', () => {
    it('escapes HTML when option enabled', () => {
      const escEngine = new TemplateEngine({ escapeHtml: true });
      expect(
        escEngine.render('{{content}}', { content: '<script>alert("xss")</script>' }),
      ).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    });

    it('does not escape when option disabled', () => {
      expect(
        engine.render('{{content}}', { content: '<b>bold</b>' }),
      ).toBe('<b>bold</b>');
    });
  });

  // ── Custom Delimiters ─────────────────────────────────────────────

  describe('custom delimiters', () => {
    it('supports custom open/close tags', () => {
      const customEngine = new TemplateEngine({ openTag: '${', closeTag: '}' });
      expect(customEngine.render('Hello, ${name}!', { name: 'World' })).toBe('Hello, World!');
    });
  });

  // ── Compile ────────────────────────────────────────────────────────

  describe('compile', () => {
    it('returns a compiled template with source', () => {
      const compiled = engine.compile('Hello, {{name}}!');
      expect(compiled.source).toBe('Hello, {{name}}!');
    });

    it('compiled template renders correctly', () => {
      const compiled = engine.compile('Hello, {{name}}!');
      expect(compiled.render({ name: 'World' })).toBe('Hello, World!');
    });

    it('compiled template can render multiple times', () => {
      const compiled = engine.compile('Hello, {{name}}!');
      expect(compiled.render({ name: 'Alice' })).toBe('Hello, Alice!');
      expect(compiled.render({ name: 'Bob' })).toBe('Hello, Bob!');
    });

    it('compiled template uses registered formatters', () => {
      const compiled = engine.compile('{{name | upper}}');
      expect(compiled.render({ name: 'ava' })).toBe('AVA');
    });
  });

  // ── Edge Cases ─────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('handles empty string values', () => {
      expect(engine.render('{{x}}', { x: '' })).toBe('');
    });

    it('handles adjacent variables', () => {
      expect(engine.render('{{a}}{{b}}', { a: 'hello', b: 'world' })).toBe('helloworld');
    });

    it('handles variable at start and end', () => {
      expect(engine.render('{{a}}', { a: 'only' })).toBe('only');
    });

    it('handles repeated variables', () => {
      expect(engine.render('{{a}} and {{a}}', { a: 'same' })).toBe('same and same');
    });
  });
});

// Helper to import stringify for tests
function stringify(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}
