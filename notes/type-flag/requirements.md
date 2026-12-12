# What consumers need before conversion

A command router needs to stop at a command name and resume with a different schema. A wrapper needs the original spelling of each option. An editor that accepts assignments needs to recognize its own names before the parser splits them. A map of converted values cannot serve all three.

## Where the beta loses information

Run this in a directory with `type-flag@5.0.0-beta.28` installed (verified 2026-12-12 on Node.js 26.13.0):

```sh
node --input-type=module -e '
import { typeFlag } from "type-flag";
for (const args of [["--name"], ["--name="], ["--name", ""], ["--a[b=c]=d"], ["--http1.1"], ["--name", "--help"]]) {
    const input = args.slice();
    console.log(input, typeFlag({name: String}, args).entries, args);
}'
```

The first three inputs all give `[ { type: 'flag', name: 'name', value: '' } ]` and leave `args` empty. A consumer cannot distinguish an omitted value from an explicit empty string. The beta [substitutes an empty string before conversion](https://github.com/privatenumber/type-flag/blob/v5.0.0-beta.28/src/type-flag.ts#L74-L82) and [removes consumed arguments](https://github.com/privatenumber/type-flag/blob/v5.0.0-beta.28/src/type-flag.ts#L191-L195).

The next two inputs give unknown flags named `a[b` and `http1`, with values `c]=d` and `1`. The [first delimiter wins](https://github.com/privatenumber/type-flag/blob/v5.0.0-beta.28/src/argv-iterator.ts#L89-L101). Adding more delimiters cannot tell which `=` belongs to a predicate or whether a dot belongs to a name.

The last input gives `name: ''` and a separate unknown flag `help`. Consuming every following token would instead set `name` to `--help`. A router that handles help must know which rule applies before it selects a command. See [dash-prefixed values](./dash-prefixed-values.md) for the trade-off.

## Design constraints

- Keep tokenized input intact. Preserve the argument index and the part of the token that supplied each name and value. In `-vnfile`, a Boolean `v` and a string `n` share an argument, and `file` belongs to `n`.
- Stop before interpreting a child command's arguments. In `--output build test -x`, `build` is a value if `output` takes one. Only `test` selects the next schema. A bare `--` ends option recognition.
- Allow exact spelling and consumer-defined assignment boundaries. `--a[b=c]=d` can assign `d` to `a[b=c]`. Bare `--help` can request help while `--help=text` assigns a value. Preserve order and duplicates so the consumer can reject repeated assignments before acting on a control flag.
- Keep parsing independent of process state, output, exit and command execution. A caller can supply tokens from an embedded shell and inspect the result without running a command.

These constraints apply before aggregation. They do not require every typed parse to allocate a token log, or every consumer to import a selector grammar.

## Scanner

The [scanner](../../src/scan.ts) reads one option or argument at a time. A router can stop at `test` in the example above and resume with the child command's schema. Both scans use indices into the original input, so diagnostics can point to the right argument without reconstructing it.

A required value takes the next argument unless it is `--`. This lets a wrapper accept `--pattern -x` even if it also defines `-x` as a switch. Adding a switch cannot change the meaning of an existing value. The cost is that `--name --help` sets `name` to `--help` and never requests help. The scanner cannot distinguish a typo from a literal string. A consumer that rejects this ambiguity can check whether `valueIndex` points to a separate dash-prefixed argument and suggest `--name=--help` for a literal value.

For `-ab=c`, a declaration of the whole spelling wins, then a declaration of `-ab`, then short-option grouping. This keeps `-ab` and `-ab=c` consistent. When the consumer owns the assignment syntax, `exactOnly` leaves unmatched options intact. The consumer can recognize a bare `--help` and parse `--a[b=c]=d` itself without teaching the scanner about predicates. See the [scanner tests](../../tests/specs/scan.ts) for both modes.

## Typed parser

The [parser](../../src/parser.ts) prepares the spelling lookup once for callers that parse many commands with the same schema. It keeps a separate list of flags that need a default or an empty array. A call visits that list even for empty input, but it skips absent scalar flags without defaults. Those keys are optional in the inferred result.

Each call owns its result arrays. Mutable defaults require a factory so callers can construct fresh values without the parser guessing how to clone them. A converter can return `undefined` deliberately, so the parser checks whether the key exists before applying a default.

The parser converts each occurrence as it arrives. For `--count=bad --count=2`, the first conversion fails even though the last value would otherwise win. Only unknown options retain their tokens in a successful result. Without a declaration, the parser cannot tell whether `file` in `--unknown file` is a value, so it leaves `file` positional. Callers that need every spelling in order can use the scanner directly. See the [parser tests](../../tests/specs/parser.ts).

## Package boundary

Use one [ESM entry point](../../src/index.ts) with standalone exports. None needs a runtime dependency. Reconsider subpaths if an extension adds a runtime dependency or prevents browser bundling.

Build without `pkgroll --minify`: preserving function names emitted top-level calls that kept unrelated code in a spelling-only consumer. Check the built package with `pnpm build` followed by `pnpm -C benchmarks run size`. On Node 24.13.1 with esbuild 0.28.1 targeting ES2022, the [browser consumers](../../benchmarks/size.js) measured `flagNameToKebab (checkout) 293 bytes minified` and `typeFlag (checkout) 3322 bytes minified`. The beta.28 consumers measured 5001 and 6900 bytes respectively. These compare whole versions, including parser changes. Before enabling build-time minification, check the emitted consumers for retained features again.

## Extension boundaries

A command router can pass the result of `prepareFlags` to `scan` and defer `parseTokens` until it knows whether to run the command or show help. Pass tokens from the same grammar and the original argument array: the parser looks up converters by spelling and uses the index of `--` to collect the remaining arguments. Only the router needs to buffer tokens. The [extension tests](../../tests/specs/extensions.ts) show how to switch grammars without losing the original indices.

The [negation helper](../../src/negation.ts) adds spellings to a copy of the lookup before scanning. An explicit `--no-cache` declaration wins, even when it takes a value. A generated `--no-cache` inverts the normal Boolean value, including explicit assignments. This keeps negation out of the scanner and gives the router and parser the same view of each spelling.

The [Standard Schema adapter](../../src/standard-schema.ts) turns a synchronous validator into a converter. Explicit adaptation avoids mistaking a callable schema for a converter or a schema's own `default` method for a flag default. The adapter can handle only the promise returned by `validate`. For example, [Zod 4.4.3](https://github.com/colinhacks/zod/blob/v4.4.3/packages/zod/src/v4/core/schemas.ts#L309-L315) tries synchronous parsing before retrying asynchronously. With `z.string().transform(async () => { throw new Error('late rejection'); })` on Node 24.13.1, the first attempt caused an unhandled rejection even after the caller caught the synchronous error. Use synchronous schemas only.
