import { describe, test, expect } from 'manten';
import { scan, type Grammar } from '../../src/scan.ts';

const grammar: Grammar = {
	options: new Map([
		['--name', {
			name: 'name',
			takesValue: true,
		}],
		['--verbose', { name: 'verbose' }],
		['-n', {
			name: 'name',
			takesValue: true,
		}],
		['-v', { name: 'verbose' }],
		['-😀', { name: 'emoji' }],
		['--名前', {
			name: 'japanese',
			takesValue: true,
		}],
	]),
};

const tokens = (
	args: readonly string[],
	scanGrammar = grammar,
	start?: number,
) => [...scan(Object.freeze(args.slice()), scanGrammar, start)];

// Index 1 throws when read, so a test can prove the scanner never looks ahead
const throwingArgs = (first: string) => {
	const args = [first, ''];
	Object.defineProperty(args, 1, {
		get: () => {
			throw new Error('read args[1]');
		},
	});
	return Object.freeze(args);
};

describe('scan', () => {
	test('arguments, lone dash, and end', () => {
		expect(tokens(['a', '-', '', '--', '--name', 'x'])).toStrictEqual([
			{
				kind: 'argument',
				raw: 'a',
				index: 0,
			},
			{
				kind: 'argument',
				raw: '-',
				index: 1,
			},
			{
				kind: 'argument',
				raw: '',
				index: 2,
			},
			{
				kind: 'end',
				raw: '--',
				index: 3,
			},
		]);
	});

	test('inline empty, separate empty, and missing values stay distinct', () => {
		const value = (args: string[]) => {
			const [token] = tokens(args);
			return token.kind === 'value' ? [token.value, token.valueIndex] : token;
		};
		expect(value(['--name='])).toStrictEqual(['', 0]);
		expect(value(['--name', ''])).toStrictEqual(['', 1]);
		expect(value(['--name'])).toStrictEqual([undefined, undefined]);
		expect(value(['-n='])).toStrictEqual(['', 0]);
		expect(value(['-n', ''])).toStrictEqual(['', 1]);
		expect(value(['-n'])).toStrictEqual([undefined, undefined]);

		// Only = is a delimiter, so : stays in an attached short value
		expect(value(['-n:foo'])).toStrictEqual([':foo', 0]);
	});

	test('a required value consumes the next token except --', () => {
		expect(tokens(['--name', '--help'])).toStrictEqual([{
			kind: 'value',
			raw: '--name',
			index: 0,
			offset: 2,
			spelling: '--name',
			name: 'name',
			value: '--help',
			valueIndex: 1,
		}]);

		expect(tokens(['--name', '--', 'x'])).toStrictEqual([
			{
				kind: 'value',
				raw: '--name',
				index: 0,
				offset: 2,
				spelling: '--name',
				name: 'name',
				value: undefined,
				valueIndex: undefined,
			},
			{
				kind: 'end',
				raw: '--',
				index: 1,
			},
		]);
	});

	test('splits only at =, and keeps the value of an unknown assignment', () => {
		expect(tokens(['--name=a=b', '--http1.1', '--a[b=c]=d', '--verbose=', '-x=1'])).toStrictEqual([
			{
				kind: 'value',
				raw: '--name=a=b',
				index: 0,
				offset: 2,
				spelling: '--name',
				name: 'name',
				value: 'a=b',
				valueIndex: 0,
			},
			{
				kind: 'unknown',
				raw: '--http1.1',
				index: 1,
				offset: 2,
				spelling: '--http1.1',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '--a[b=c]=d',
				index: 2,
				offset: 2,
				spelling: '--a[b',
				value: 'c]=d',
			},
			{
				kind: 'switch',
				raw: '--verbose=',
				index: 3,
				offset: 2,
				spelling: '--verbose',
				name: 'verbose',
				value: '',
			},
			{
				kind: 'unknown',
				raw: '-x=1',
				index: 4,
				offset: 1,
				spelling: '-x',
				value: '1',
			},
		]);
	});

	test('groups short options and gives the rest of the token to a value option', () => {
		expect(tokens(['-vnfile', '-xv', '-vn', 'next'])).toStrictEqual([
			{
				kind: 'switch',
				raw: '-vnfile',
				index: 0,
				offset: 1,
				spelling: '-v',
				name: 'verbose',
				value: undefined,
			},
			{
				kind: 'value',
				raw: '-vnfile',
				index: 0,
				offset: 2,
				spelling: '-n',
				name: 'name',
				value: 'file',
				valueIndex: 0,
			},
			{
				kind: 'unknown',
				raw: '-xv',
				index: 1,
				offset: 1,
				spelling: '-x',
				value: undefined,
			},
			{
				kind: 'switch',
				raw: '-xv',
				index: 1,
				offset: 2,
				spelling: '-v',
				name: 'verbose',
				value: undefined,
			},
			{
				kind: 'switch',
				raw: '-vn',
				index: 2,
				offset: 1,
				spelling: '-v',
				name: 'verbose',
				value: undefined,
			},
			{
				kind: 'value',
				raw: '-vn',
				index: 2,
				offset: 2,
				spelling: '-n',
				name: 'name',
				value: 'next',
				valueIndex: 3,
			},
		]);
	});

	test('a switch with = ends its group', () => {
		expect(tokens(['-v=n'])).toStrictEqual([{
			kind: 'switch',
			raw: '-v=n',
			index: 0,
			offset: 1,
			spelling: '-v',
			name: 'verbose',
			value: 'n',
		}]);
	});

	test('splits short groups by code point and reports UTF-16 offsets', () => {
		expect(tokens(['-😀vn😀', '--名前=値'])).toStrictEqual([
			{
				kind: 'switch',
				raw: '-😀vn😀',
				index: 0,
				offset: 1,
				spelling: '-😀',
				name: 'emoji',
				value: undefined,
			},
			{
				kind: 'switch',
				raw: '-😀vn😀',
				index: 0,
				offset: 3,
				spelling: '-v',
				name: 'verbose',
				value: undefined,
			},
			{
				kind: 'value',
				raw: '-😀vn😀',
				index: 0,
				offset: 4,
				spelling: '-n',
				name: 'name',
				value: '😀',
				valueIndex: 0,
			},
			{
				kind: 'value',
				raw: '--名前=値',
				index: 1,
				offset: 2,
				spelling: '--名前',
				name: 'japanese',
				value: '値',
				valueIndex: 1,
			},
		]);
	});

	test('an exact spelling wins over splitting', () => {
		const exactGrammar: Grammar = {
			options: new Map([
				['-vn', { name: 'vn' }],
				['--a=b', {
					name: 'assignment',
					takesValue: true,
				}],
				['-v', { name: 'verbose' }],
			]),
		};
		expect(tokens(['-vn', '--a=b', 'c'], exactGrammar)).toStrictEqual([
			{
				kind: 'switch',
				raw: '-vn',
				index: 0,
				offset: 1,
				spelling: '-vn',
				name: 'vn',
				value: undefined,
			},
			{
				kind: 'value',
				raw: '--a=b',
				index: 1,
				offset: 2,
				spelling: '--a=b',
				name: 'assignment',
				value: 'c',
				valueIndex: 2,
			},
		]);
	});

	test('a declared short spelling before = wins over splitting', () => {
		const assigned: Grammar = {
			options: new Map([
				// `-ab=c` would otherwise read as `-a` with the value `b=c`
				['-a', {
					name: 'a',
					takesValue: true,
				}],
				['-ab', {
					name: 'ab',
					takesValue: true,
				}],
				['-cd', { name: 'cd' }],
			]),
		};
		expect(tokens(['-ab=c', '-ab=', '-cd=e'], assigned)).toStrictEqual([
			{
				kind: 'value',
				raw: '-ab=c',
				index: 0,
				offset: 1,
				spelling: '-ab',
				name: 'ab',
				value: 'c',
				valueIndex: 0,
			},
			{
				kind: 'value',
				raw: '-ab=',
				index: 1,
				offset: 1,
				spelling: '-ab',
				name: 'ab',
				value: '',
				valueIndex: 1,
			},
			{
				kind: 'switch',
				raw: '-cd=e',
				index: 2,
				offset: 1,
				spelling: '-cd',
				name: 'cd',
				value: 'e',
			},
		]);
	});

	test('an undeclared short spelling before = splits into a group', () => {
		expect(tokens(['-xv=c'])).toStrictEqual([
			{
				kind: 'unknown',
				raw: '-xv=c',
				index: 0,
				offset: 1,
				spelling: '-x',
				value: undefined,
			},
			{
				kind: 'switch',
				raw: '-xv=c',
				index: 0,
				offset: 2,
				spelling: '-v',
				name: 'verbose',
				value: 'c',
			},
		]);
	});

	test('-- inside an option token is not the end token', () => {
		expect(tokens(['--=x', '-v-x', '-=x'])).toStrictEqual([
			{
				kind: 'unknown',
				raw: '--=x',
				index: 0,
				offset: 2,
				spelling: '--',
				value: 'x',
			},
			{
				kind: 'switch',
				raw: '-v-x',
				index: 1,
				offset: 1,
				spelling: '-v',
				name: 'verbose',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '-v-x',
				index: 1,
				offset: 2,
				spelling: '--',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '-v-x',
				index: 1,
				offset: 3,
				spelling: '-x',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '-=x',
				index: 2,
				offset: 1,
				spelling: '-=',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '-=x',
				index: 2,
				offset: 2,
				spelling: '-x',
				value: undefined,
			},
		]);
	});

	test('exactOnly does not split a declared short spelling at =', () => {
		const exactOnly: Grammar = {
			options: new Map([['-ab', {
				name: 'ab',
				takesValue: true,
			}]]),
			exactOnly: true,
		};
		expect(tokens(['-ab=c'], exactOnly)).toStrictEqual([{
			kind: 'unknown',
			raw: '-ab=c',
			index: 0,
			offset: 1,
			spelling: '-ab=c',
			value: undefined,
		}]);
	});

	test('exactOnly reports selector-like tokens unsplit', () => {
		const exactOnly: Grammar = {
			options: new Map([['--help', { name: 'help' }]]),
			exactOnly: true,
		};
		expect(tokens(['--a[b=c]=d', '--http1.1', '-vn', '--help', '--help=text'], exactOnly)).toStrictEqual([
			{
				kind: 'unknown',
				raw: '--a[b=c]=d',
				index: 0,
				offset: 2,
				spelling: '--a[b=c]=d',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '--http1.1',
				index: 1,
				offset: 2,
				spelling: '--http1.1',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '-vn',
				index: 2,
				offset: 1,
				spelling: '-vn',
				value: undefined,
			},
			{
				kind: 'switch',
				raw: '--help',
				index: 3,
				offset: 2,
				spelling: '--help',
				name: 'help',
				value: undefined,
			},
			{
				kind: 'unknown',
				raw: '--help=text',
				index: 4,
				offset: 2,
				spelling: '--help=text',
				value: undefined,
			},
		]);
	});

	test('never reads the next token for attached values, switches, or unknowns', () => {
		for (const first of ['--name=x', '-nfile', '--verbose', '-v', '--unknown', '-x']) {
			const iterator = scan(throwingArgs(first), grammar);
			expect(iterator.next().done).toBe(false);
		}

		// Positive control: a value option without an attached value reads it
		expect(() => scan(throwingArgs('--name'), grammar).next()).toThrow('read args[1]');
	});

	test('resumes from a command boundary with absolute indices', () => {
		const args = Object.freeze(['--name', 'build', 'test', '-x', '--', '-v']);
		const iterator = scan(args, grammar);
		const parent = [];
		let command;
		for (const token of iterator) {
			if (token.kind === 'argument') {
				command = token;
				break;
			}
			parent.push(token);
		}

		expect(parent).toStrictEqual([{
			kind: 'value',
			raw: '--name',
			index: 0,
			offset: 2,
			spelling: '--name',
			name: 'name',
			value: 'build',
			valueIndex: 1,
		}]);
		expect(command).toStrictEqual({
			kind: 'argument',
			raw: 'test',
			index: 2,
		});
		expect(iterator.next().done).toBe(true);

		const child: Grammar = {
			options: new Map([['-x', { name: 'x' }]]),
		};
		expect([...scan(args, child, command!.index + 1)]).toStrictEqual([
			{
				kind: 'switch',
				raw: '-x',
				index: 3,
				offset: 1,
				spelling: '-x',
				name: 'x',
				value: undefined,
			},
			{
				kind: 'end',
				raw: '--',
				index: 4,
			},
		]);
		expect(args).toStrictEqual(['--name', 'build', 'test', '-x', '--', '-v']);
	});
});
