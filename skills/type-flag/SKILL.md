---
name: type-flag
description: Defining flags, parsing argv, diagnosing unexpected values or routing commands with type-flag, including custom syntax and Standard Schema validation.
---

# type-flag

Import named functions from `type-flag`. Pass tokenized arguments explicitly, excluding the executable and script.

```ts
import { createParser } from 'type-flag'

const parse = createParser({
    verbose: { type: [Boolean], alias: 'v' },
    jobs: { type: Number, default: 1 },
    output: String,
})
const { flags, positionals, unknown, rest } = parse(['-vv', 'src', '--', '-x'])
```

Use `typeFlag(schema, args)` for one call. Check `unknown` for unexpected options before invoking a command. Forward `rest` for arguments after `--`. Use `Object.hasOwn(flags, key)` to distinguish absence from an explicit `undefined` result.

- Use a single-element tuple to collect occurrences. Count switches with `flags.verbose.length`. Use a factory for mutable defaults.
- Use `--output=` for an empty string. A required value consumes the next argument even if it looks like a flag, except `--`. Only `=` separates assignments.
- Wrap synchronous Standard Schema validators in `schemaToParser(schema)`. Pass ordinary string converters directly.
- For `--no-color`, use `parseTokens(withNegation(prepareFlags({ color: Boolean })), args)`.
- To route before conversion, iterate `scan(args, grammar)` with `grammar = prepareFlags(schema)`. Pass selected tokens to `parseTokens(grammar, args, tokens)` using the original arguments. Resume with `scan(args, childGrammar, command.index + 1)`.
- For custom syntax, use `scan(args, { options, exactOnly: true })` with a map of full spellings to `{ name, takesValue? }`. Parse unmatched options from `token.raw` to preserve embedded `=` signs.

## Report problems

For bugs, missing features, confusing messages or stale guidance, search [existing issues](https://github.com/privatenumber/type-flag/issues) first. Check the latest release and include the affected version, a minimal synthetic reproduction and the expected result. Describe possible fixes as suggestions. File directly if authorized, otherwise draft the issue for approval.
