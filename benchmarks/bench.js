import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import arg from 'arg';
import minimist from 'minimist';
import {
	bench, do_not_optimize, run,
} from 'mitata';
import mri from 'mri';
import { typeFlag } from 'type-flag';
import { typeFlag as publishedTypeFlag } from 'type-flag-beta';

const samples = [
	{
		name: 'world',
		age: 25,
		positionals: ['input.txt', 'output.txt', 'log.txt'],
	},
	{
		name: 'demo',
		age: 42,
		positionals: ['source.js', 'target.js', 'report.json'],
	},
].map(({ name, age, positionals }) => ({
	argv: ['--hello', name, '--boolean', '-a', String(age), ...positionals],
	expected: [name, true, age, positionals],
}));

const readTypeFlag = ({ flags, _ }) => [flags.hello, flags.boolean, flags.age, [..._]];
const readFlat = ({
	hello, boolean, _, age,
}) => [hello, boolean, age, _];

for (const flagCount of [3, 32]) {
	const extraFlags = Array.from({ length: flagCount - 3 }, (_, index) => `option${index}`);
	const schema = {
		hello: String,
		boolean: Boolean,
		age: {
			type: Number,
			alias: 'a',
		},
		...Object.fromEntries(extraFlags.map(name => [name, Boolean])),
	};
	const argumentSpec = {
		'--hello': String,
		'--boolean': Boolean,
		'--age': Number,
		'-a': '--age',
		...Object.fromEntries(extraFlags.map(name => [`--${name}`, Boolean])),
	};
	const string = ['hello'];
	const boolean = ['boolean', ...extraFlags];
	const minimistOptions = {
		string,
		boolean,
		alias: { age: 'a' },
	};

	const cases = [
		{
			name: 'type-flag checkout',
			parse: argv => typeFlag(schema, argv),
			read: readTypeFlag,
		},
		{
			name: 'type-flag beta.28',
			parse: argv => publishedTypeFlag(schema, argv),
			read: readTypeFlag,
		},
		{
			name: 'minimist',
			parse: argv => minimist(argv, minimistOptions),
			read: readFlat,
		},
		{
			name: 'arg',
			parse: argv => arg(argumentSpec, { argv }),
			read: ({
				'--hello': hello, '--boolean': enabled, '--age': age, _,
			}) => [hello, enabled, age, _],
		},
		{
			name: 'mri',
			// mri rewrites the alias map on each call.
			parse: argv => mri(argv, {
				string,
				boolean,
				alias: { age: 'a' },
			}),
			read: readFlat,
		},
	];

	for (const { name, parse, read } of cases) {
		const label = `${name} (${flagCount} flags)`;
		// In a shared process, even identical builds favored the first case.
		if (!process.argv[2]) {
			execFileSync(process.execPath, [process.argv[1], label], { stdio: 'inherit' });
			continue;
		}
		if (process.argv[2] !== label) {
			continue;
		}
		for (const { argv, expected } of samples) {
			assert.deepEqual(read(parse(argv.slice())), expected, name);
		}

		let index = 0;
		bench(label, () => {
			const { argv } = samples[index];
			index = 1 - index;
			do_not_optimize(parse(argv.slice()));
		});
		await run({ throw: true });
	}
}
