import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import arg from 'arg';
import minimist from 'minimist';
import {
	bench, do_not_optimize, run,
} from 'mitata';
import mri from 'mri';
import { createParser, typeFlag } from 'type-flag';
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

const readTypeFlag = ({ flags, positionals }) => [
	flags.hello, flags.boolean, flags.age, positionals,
];
const readFlat = ({
	hello, boolean, _, age,
}) => [hello, boolean, age, _];

const cases = [3, 32].flatMap((flagCount) => {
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

	return [
		{
			name: 'type-flag checkout',
			parse: argv => typeFlag(schema, argv),
			read: readTypeFlag,
		},
		{
			name: 'type-flag prepared',
			parse: createParser(schema),
			read: readTypeFlag,
		},
		{
			name: 'type-flag beta.28',
			parse: argv => publishedTypeFlag(schema, argv),
			read: ({ flags, _ }) => [flags.hello, flags.boolean, flags.age, [..._]],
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
	].map(({ name, parse, read }) => ({
		label: `${name} (${flagCount} flags)`,
		parse,
		read,
	}));
});

const [, script, selected] = process.argv;
if (selected === undefined) {
	// In a shared process, even identical builds favored the first case.
	for (const { label } of cases) {
		execFileSync(process.execPath, [script, label], { stdio: 'inherit' });
	}
} else {
	const match = cases.find(({ label }) => label === selected);
	assert.ok(match, `Unknown benchmark: ${selected}`);
	const { parse, read } = match;
	for (const { argv, expected } of samples) {
		assert.deepEqual(read(parse(argv.slice())), expected, selected);
	}

	let index = 0;
	bench(selected, () => {
		const { argv } = samples[index];
		index = 1 - index;
		do_not_optimize(parse(argv.slice()));
	});
	await run({ throw: true });
}
