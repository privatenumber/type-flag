import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import zlib from 'node:zlib';
import { build, version } from 'esbuild';

const consumers = {
	typeFlag: {
		source: packageName => `
			import { typeFlag } from '${packageName}';
			export const parse = argv => typeFlag({ dryRun: Boolean }, argv).flags;
		`,
		verify: ({ parse }, published) => {
			assert.deepEqual({ ...parse(['--dry-run']) }, { dryRun: true });
			assert.deepEqual({ ...parse([]) }, published ? { dryRun: undefined } : {});
		},
	},
	flagNameToKebab: {
		source: packageName => `export { flagNameToKebab } from '${packageName === 'type-flag' ? packageName : `${packageName}/internal`}';`,
		verify: ({ flagNameToKebab }) => {
			assert.equal(flagNameToKebab('dryRun'), 'dry-run');
			assert.equal(flagNameToKebab('apiURL'), 'api-url');
		},
	},
	scan: {
		source: () => 'export { scan } from \'type-flag\';',
		verify: ({ scan }) => {
			const options = new Map([['-v', { name: 'verbose' }]]);
			assert.deepEqual([...scan(['-vv'], { options })].map(token => token.name), ['verbose', 'verbose']);
		},
	},
	withNegation: {
		source: () => `
			import { prepareFlags, parseTokens, withNegation } from 'type-flag';
			const grammar = withNegation(prepareFlags({ color: Boolean }));
			export const parse = argv => parseTokens(grammar, argv).flags;
		`,
		verify: ({ parse }) => assert.equal(parse(['--no-color']).color, false),
	},
	schemaToParser: {
		source: () => 'export { schemaToParser } from \'type-flag\';',
		verify: ({ schemaToParser }) => {
			const parse = schemaToParser({ '~standard': { validate: value => ({ value: Number(value) }) } });
			assert.equal(parse('42'), 42);
		},
	},
};

process.stdout.write(`esbuild ${version} on Node ${process.version} (browser, ESM, ES2022)\n`);

for (const [name, { source, verify }] of Object.entries(consumers)) {
	for (const [label, packageName] of [['checkout', 'type-flag'], ['beta.28', 'type-flag-beta']]) {
		const published = label === 'beta.28';
		if (published && name !== 'typeFlag' && name !== 'flagNameToKebab') {
			continue;
		}
		const { metafile, outputFiles } = await build({
			absWorkingDir: import.meta.dirname,
			stdin: {
				contents: source(packageName),
				resolveDir: import.meta.dirname,
			},
			bundle: true,
			minify: true,
			write: false,
			format: 'esm',
			platform: 'browser',
			target: 'es2022',
			metafile: true,
		});
		const [output] = Object.values(metafile.outputs);
		const [{ contents }] = outputFiles;
		assert.deepEqual(output.imports, []);
		const encoded = Buffer.from(contents).toString('base64');
		verify(await import(`data:text/javascript;base64,${encoded}`), published);
		if (!published) {
			const code = outputFiles[0].text;
			if (name !== 'withNegation') {
				assert.doesNotMatch(code, /--no-/);
			}
			if (name !== 'schemaToParser') {
				assert.doesNotMatch(code, /~standard/);
			}
			if (name === 'scan' || name === 'flagNameToKebab') {
				assert.doesNotMatch(code, /Duplicate option/);
			}
		}

		process.stdout.write(`${name} (${label}) ${contents.length} bytes minified, ${zlib.gzipSync(contents).length} bytes gzip\n`);
		for (const [file, { bytesInOutput }] of Object.entries(output.inputs)) {
			if (bytesInOutput > 0) {
				process.stdout.write(`  ${file} (${bytesInOutput} bytes)\n`);
			}
		}
	}
}
