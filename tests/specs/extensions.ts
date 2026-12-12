import assert from 'node:assert/strict';
import { type } from 'arktype';
import { expectTypeOf } from 'expect-type';
import { describe, test } from 'manten';
import * as v from 'valibot';
import * as z from 'zod';
import { withNegation } from '../../src/negation.ts';
import { parseTokens, prepareFlags, typeFlag } from '../../src/parser.ts';
import { scan, type Token } from '../../src/scan.ts';
import { schemaToParser } from '../../src/standard-schema.ts';

describe('extensions', () => {
	test('routes before conversion and preserves child argument indices', () => {
		let calls = 0;
		const parent = prepareFlags({
			output: (value: string) => {
				calls += 1;
				return value;
			},
		});
		const args = ['--output', 'build', 'test', '--count=2', '--other', '--', '-x'];
		const selected: Token[] = [];
		for (const token of scan(args, parent)) {
			if (token.kind === 'argument') {
				assert.equal(token.raw, 'test');
				assert.equal(calls, 0);
				const child = prepareFlags({ count: Number });
				const result = parseTokens(child, args, scan(args, child, token.index + 1));
				assert.equal(result.flags.count, 2);
				assert.equal(result.unknown[0]!.index, 4);
				assert.deepEqual(result.rest, ['-x']);
				break;
			}
			selected.push(token);
		}
		assert.equal(parseTokens(parent, args, selected).flags.output, 'build');
		assert.equal(calls, 1);
	});

	test('negates long switches in order without overriding declarations', () => {
		const base = prepareFlags({
			useColor: [Boolean],
			cache: Boolean,
			noCache: String,
			n: Boolean,
		});
		const grammar = withNegation(base);
		const result = parseTokens(grammar, ['--use-color', '--no-useColor', '--no-use-color=false', '--no-cache=x', '--no-n', '--no-no-cache']);
		expectTypeOf(result.flags.useColor).toEqualTypeOf<boolean[]>();
		assert.deepEqual(result.flags.useColor, [true, false, true]);
		assert.equal(result.flags.noCache, 'x');
		assert.deepEqual(result.unknown.map(token => token.raw), ['--no-n', '--no-no-cache']);
		assert.equal(parseTokens(base, ['--no-use-color']).unknown.length, 1);
		assert.throws(() => parseTokens(grammar, ['--no-use-color=x']), /--no-use-color: Expected true or false/);
	});

	test('adapts object and callable schemas without treating their members as configuration', () => {
		const schema = {
			size: schemaToParser(type("'small' | 'large'")),
			count: schemaToParser(z.string().transform(Number)),
			tag: [schemaToParser(v.picklist(['a', 'b']))],
		} as const;
		const { flags } = typeFlag(schema, ['--size=small', '--count=2', '--tag=a']);
		expectTypeOf(flags).toEqualTypeOf<{
			size?: 'small' | 'large';
			count?: number;
			tag: ('a' | 'b')[];
		}>();
		assert.deepEqual({ ...flags }, {
			size: 'small',
			count: 2,
			tag: ['a'],
		});
		assert.throws(() => typeFlag(schema, ['--size=other']), /--size:/);
		// @ts-expect-error Callable schemas must use their validation protocol.
		prepareFlags({ size: type('string') });
	});

	test('rejects asynchronous validation even if it later fails', () => {
		const validate = schemaToParser({
			'~standard': {
				version: 1,
				vendor: 'test',
				validate: async () => {
					throw new Error('late rejection');
				},
			},
		});
		assert.throws(() => typeFlag({ name: validate }, ['--name=a']), /--name: Async schemas are not supported/);
	});
});
