<p align="center">
	<img width="100" src=".github/logo.webp">
</p>
<h1 align="center">
	type-flag
	<br>
	<a href="https://npm.im/type-flag"><img src="https://badgen.net/npm/v/type-flag"></a> <a href="https://npm.im/type-flag"><img src="https://badgen.net/npm/dm/type-flag"></a>
</h1>

Parse an array of command-line arguments into typed values. Pass the arguments explicitly so the same parser works in a Node CLI, a browser or a test. It has no runtime dependencies.

```ts
import { typeFlag } from 'type-flag'

const result = typeFlag({
    dryRun: Boolean,
    jobs: {
        type: Number,
        alias: 'j',
        default: 1
    },
    tag: [String]
}, ['--dry-run', '-j4', '--tag=a', '--tag', 'b', 'src', '--', '-x'])

result.flags // { dryRun: true, jobs: 4, tag: ['a', 'b'] }
result.positionals // ['src']
result.rest // ['-x']
result.unknown // []
```

In Node, pass `process.argv.slice(2)` as the second argument. For command routing and generated help, see [Cleye](https://github.com/privatenumber/cleye).

<p align="center">
	<a href="https://github.com/sponsors/privatenumber/sponsorships?tier_id=398771"><img width="412" src="https://raw.githubusercontent.com/privatenumber/sponsors/master/banners/assets/donate.webp"></a>
	<a href="https://github.com/sponsors/privatenumber/sponsorships?tier_id=397608"><img width="412" src="https://raw.githubusercontent.com/privatenumber/sponsors/master/banners/assets/sponsor.webp"></a>
</p>
<p align="center"><sup><i>Already a sponsor?</i> Join the discussion in the <a href="https://github.com/pvtnbr/tsx">Development repo</a>!</sup></p>

## Install the preview

```sh
npm i 'github:privatenumber/type-flag#npm/redesign'
```

## Define flags

Use `createParser` to prepare a schema once and parse several inputs. Each call returns independent arrays and a `flags` object with no prototype.

```ts
import { createParser } from 'type-flag'

const parse = createParser({
    verbose: {
        type: [Boolean],
        alias: 'v'
    },
    output: String,
    url: (value: string) => new URL(value),
    include: {
        type: [String],
        default: () => ['src']
    }
})

parse(['-vv', '--url=https://example.com']).flags.url?.hostname // 'example.com'
parse([]).flags // { verbose: [], include: ['src'] }
```

- `Boolean` accepts a bare switch or an explicit `=true` or `=false`. In `--verbose false`, `false` is positional.
- `String`, `Number` and custom converters require a value. `Number` rejects blank strings and non-finite results. A converter receives a string and can throw to reject it. Conversion errors are `TypeError`s with the failing `token` and original `cause`.
- A scalar is optional unless it has a default. Every occurrence must be valid. The last one wins.
- `[String]`, `[Boolean]` and other single-element tuples collect values in order. Without a default, an absent repeated flag returns `[]`.
- Set `default` to a string, number, boolean, `null` or a function. The parser calls the function only if the flag is absent. Use a factory for arrays and objects.

### Spellings and values

One-character keys use one dash (`-v`). Longer keys accept both the exact name and its kebab spelling (`--dryRun`, `--dry-run`). Use `flagNameToKebab('apiURL')` to get `api-url`. An alias takes one character. Duplicate spellings throw when the parser prepares the schema.

Group short switches as `-vv`. A value-taking option consumes the rest of the group: `-vj4` means `-v -j 4` when `j` takes a value. Only `=` separates an assignment. Dots and colons are literal parts of names.

**A required value can start with a dash.** `--output --help` sets `output` to `'--help'`, even if `help` is a switch. Write `--output=--help` to make that intent clear. `--output=` supplies an empty string. `--output` at the end or immediately before `--` throws.

Unknown options appear in `unknown` in input order. In `--extra file`, `file` stays positional because the parser cannot know whether `--extra` takes a value. After `--`, all remaining arguments go into `rest` unchanged.

## Add negation or validation

```ts
import { parseTokens, prepareFlags, withNegation } from 'type-flag'

const grammar = withNegation(prepareFlags({ color: Boolean }))
parseTokens(grammar, ['--no-color']).flags.color // false
```

`withNegation` adds `--no-` spellings for long switches. Explicit declarations win. `--no-color=false` sets `color` to `true`.

Wrap a synchronous [Standard Schema](https://standardschema.dev/) validator with `schemaToParser`. The flag type follows the validator's output.

```ts
import * as z from 'zod'
import { schemaToParser, typeFlag } from 'type-flag'

const size = schemaToParser(z.enum(['small', 'large']))
typeFlag({ size }, ['--size=small']).flags.size // 'small' | 'large' | undefined
```

## Inspect arguments before conversion

`scan(args, grammar, start = 0)` yields tokens lazily. Use it to find a command before running converters or to handle a custom assignment syntax.

```ts
import { scan } from 'type-flag'

const options = new Map([['--help', { name: 'help' }]])
const args = ['--item[id=1]=new', '--help']
const tokens = [...scan(args, {
    options,
    exactOnly: true
})]
tokens[0].raw // '--item[id=1]=new'
tokens[0].kind // 'unknown'
tokens[1].kind // 'switch'
```

Map each full spelling to `{ name, takesValue? }`. Set `exactOnly` to leave unmatched options intact. Otherwise, the scanner tries the whole spelling, then the part before `=`, then short groups. Token kinds are `argument`, `end`, `unknown`, `switch` and `value`. Each token carries the original `raw` argument and its `index`. Option tokens also carry `spelling` and a UTF-16 `offset` into `raw`.

For typed parsing, use `prepareFlags(schema)` as the grammar. Pass selected tokens to `parseTokens(grammar, args, tokens)` with the same grammar and original arguments. Resume scanning a child command at `command.index + 1` to keep absolute argument indices.

## Agent Skills

This package ships with a built-in [agent skill](https://agentskills.io) for AI coding assistants. Set up [`skills-npm`](https://github.com/antfu/skills-npm) in your project to use it.

## Sponsors

<p align="center">
	<a href="https://github.com/sponsors/privatenumber">
		<img src="https://cdn.jsdelivr.net/gh/privatenumber/sponsors/sponsorkit/sponsors.svg">
	</a>
</p>
