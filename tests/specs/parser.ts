import assert from 'node:assert/strict';
import { expectTypeOf } from 'expect-type';
import { describe, test } from 'manten';
import { createParser, typeFlag } from '../../src/parser.ts';

describe('typed parser', () => {
	test('combines aliases and grouped options in input order', () => {
		const args = Object.freeze(['-vn-2', '--item-name=a', 'file', '--itemName', 'b', '--verbose=false', '--', '-v']);
		const result = typeFlag({
			verbose: {
				type: Boolean,
				alias: 'v',
			},
			n: Number,
			itemName: [String],
		}, args);
		expectTypeOf(result.flags).toEqualTypeOf<{
			verbose?: boolean;
			n?: number;
			itemName: string[];
		}>();
		assert.deepEqual(result, {
			flags: {
				__proto__: null,
				verbose: false,
				n: -2,
				itemName: ['a', 'b'],
			},
			positionals: ['file'],
			rest: ['-v'],
			unknown: [],
		});
	});

	test('keeps unknown options in order without guessing their arity', () => {
		const result = typeFlag({ v: Boolean }, ['-vx', 'a', '--x=', '--x=b']);
		assert.deepEqual(result.positionals, ['a']);
		assert.deepEqual(result.unknown.map(({
			spelling, value, index, offset,
		}) => [spelling, value, index, offset]), [
			['-x', undefined, 0, 2],
			['--x', '', 2, 2],
			['--x', 'b', 3, 2],
		]);
	});

	test('evaluates defaults only for absent options, with fresh arrays per call', () => {
		let calls = 0;
		const parse = createParser({
			count: {
				type: Number,
				default: 0,
			},
			name: String,
			tag: [String],
			list: {
				type: [Number],
				default: () => {
					calls += 1;
					return [calls];
				},
			},
		});
		const first = parse(['--list=4', '--count', '3']).flags;
		expectTypeOf(first.count).toEqualTypeOf<number>();
		expectTypeOf(first.list).toEqualTypeOf<number[]>();
		assert.deepEqual(first.list, [4]);
		assert.equal(calls, 0);
		first.tag.push('x');
		assert.deepEqual(parse([]).flags, {
			__proto__: null,
			count: 0,
			tag: [],
			list: [1],
		});
		assert.deepEqual(parse([]).flags.list, [2]);
	});

	test('distinguishes absent, missing, empty and dash-prefixed values', () => {
		const parse = createParser({
			name: String,
			help: Boolean,
		});
		assert.equal(Object.hasOwn(parse([]).flags, 'name'), false);
		assert.throws(() => parse(['--name', '--']), /--name: Missing value/);
		assert.equal(parse(['--name=']).flags.name, '');
		assert.equal(parse(['--name', '']).flags.name, '');
		assert.deepEqual(parse(['--name', '--help']).flags, {
			__proto__: null,
			name: '--help',
		});
	});

	test('rejects invalid conversions even when a later occurrence is valid', () => {
		const parse = createParser({
			count: Number,
			quiet: Boolean,
		});
		for (const value of ['', ' ', 'NaN', 'Infinity', '1e999', '1x']) {
			assert.throws(() => parse([`--count=${value}`, '--count=2']), /--count: Expected a finite number/);
		}
		assert.throws(() => parse(['--quiet=0']), /--quiet: Expected true or false/);
		assert.equal(parse(['--quiet=true']).flags.quiet, true);
	});

	test('preserves the conversion cause and the source of the failing alias', () => {
		const cause = new Error('invalid path');
		const parse = createParser({
			path: {
				type: (value: string) => {
					if (!value) {
						throw cause;
					}
					return value.split('/');
				},
				alias: 'p',
			},
		});
		assert.throws(() => parse(['a', '-p', '']), {
			cause,
			message: '-p: invalid path',
			token: {
				kind: 'value',
				name: 'path',
				spelling: '-p',
				raw: '-p',
				value: '',
				index: 1,
				offset: 1,
				valueIndex: 2,
			},
		});
		const { flags } = parse(['-px/y']);
		expectTypeOf(flags.path).toEqualTypeOf<string[] | undefined>();
		assert.deepEqual(flags.path, ['x', 'y']);
	});

	test('keeps explicit undefined distinct from absence', () => {
		const { flags } = typeFlag({
			value: {
				type: () => undefined,
				default: 1,
			},
		}, ['--value=x']);
		assert.deepEqual(flags, {
			__proto__: null,
			value: undefined,
		});
	});

	test('keeps punctuation and prototype names literal', () => {
		const { flags } = typeFlag({
			['__proto__']: String,
			constructor: [Boolean],
			'http1.1': Boolean,
			'key:part': String,
		}, ['--__proto__=x', '--constructor', '--http1.1', '--key:part=a=b']);
		assert.equal(Object.getPrototypeOf(flags), null);
		assert.deepEqual({ ...flags }, {
			['__proto__']: 'x',
			constructor: [true],
			'http1.1': true,
			'key:part': 'a=b',
		});
	});

	test('rejects ambiguous spellings at preparation time', () => {
		assert.throws(() => createParser({
			itemName: String,
			'item-name': Number,
		}), /Duplicate option: --item-name/);
		assert.throws(() => createParser({
			v: Number,
			verbose: {
				type: Boolean,
				alias: 'v',
			},
		}), /Duplicate option: -v/);
		assert.throws(() => createParser({ 'x=y': String }), /Invalid option name/);
		assert.throws(() => createParser({
			value: {
				type: String,
				alias: 'ab',
			},
		}), /Invalid alias/);
	});
});
