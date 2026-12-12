# type-flag benchmarks

Run from the repository root with the Node version in [.nvmrc](../.nvmrc) and the pnpm version in [package.json](../package.json).

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm -C benchmarks run bench
pnpm -C benchmarks run size
```

## Parse time

Mitata compares the built checkout, the npm release pinned to `type-flag@5.0.0-beta.28`, minimist, arg, and mri. Each parser gets eight argv tokens for a string flag, a valueless boolean flag, a number passed by short alias, and three positional arguments. The 32-flag run adds 29 unused boolean definitions to the same workload. Minimist and mri infer numbers from tokens.

Each parser and schema size runs in a fresh Node process. In a shared process on Node 24.13.1, even identical beta.28 builds measured 1.62 and 1.91 microseconds per parse with three flags. Swapping the imports still favored the first case.

The harness checks both samples before timing and alternates between them during timing. Each timed iteration copies argv, runs the parser and passes its result to Mitata's `do_not_optimize` without reading individual fields. Each parser does its normal per-call setup. mri also gets a fresh alias map because it modifies that map during parsing.

## Bundle size

esbuild bundles two minimal consumers per version as minified browser ESM targeting ES2022. One calls `typeFlag` with explicit argv and reads the parsed flags. The other imports `flagNameToKebab` through `./internal`. The script executes each bundle in Node, checks its result, and prints minified and gzip sizes plus each input that contributes bytes to the output.

## CPU profile

```sh
pnpm -C benchmarks run profile
```

Open `benchmarks/node_modules/.cache/typeflag.cpuprofile` in a CPU profiler. This command profiles the checkout parser on a larger argv sample.
