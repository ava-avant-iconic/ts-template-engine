# ts-template-engine

Lightweight type-safe template string engine for TypeScript.

## Features

- 🔒 **Type-safe** — full TypeScript strict mode with generics
- 🪶 **Zero dependencies** — no runtime deps, tiny bundle
- 🧩 **Variable interpolation** — `{{user.name}}` with nested path access
- 🎨 **Custom formatters** — `{{value | uppercase | truncate:20}}`
- 🔀 **Conditional blocks** — `{{#if admin}}Admin panel{{/if}}`
- 🔢 **Pluralization** — `{{count}} item{{s:count}}` with locale rules
- 🏎️ **Fast** — pre-compiled templates, minimal allocations

## Install

```bash
npm install ts-template-engine
```

## Quick Start

```typescript
import { TemplateEngine } from 'ts-template-engine';

const engine = new TemplateEngine();

// Simple interpolation
engine.render('Hello, {{name}}!', { name: 'World' });
// → "Hello, World!"

// Nested paths
engine.render('City: {{address.city}}', { address: { city: 'Berlin' } });
// → "City: Berlin"

// Custom formatters
engine.registerFormatter('upper', (v: string) => v.toUpperCase());
engine.render('{{name | upper}}', { name: 'ava' });
// → "AVA"
```

## API

### `TemplateEngine`

#### `constructor(options?: TemplateEngineOptions)`

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `openTag` | `string` | `'{{'` | Opening delimiter |
| `closeTag` | `string` | `'}}'` | Closing delimiter |
| `escapeHtml` | `boolean` | `false` | Auto-escape HTML entities |

#### `render(template: string, data: Record<string, unknown>): string`

Render a template string with the given data.

#### `compile(template: string): CompiledTemplate`

Pre-compile a template for repeated rendering.

#### `registerFormatter(name: string, fn: FormatterFn): void`

Register a custom formatter function.

## License

MIT © AVANT-ICONIC
