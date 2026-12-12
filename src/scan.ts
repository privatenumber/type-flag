export type Option = {
	readonly name: string;
	readonly takesValue?: boolean;
};

export type Grammar = {

	/**
	 * Options keyed by their full spelling, including dashes (`--name`, `-n`).
	 */
	readonly options: ReadonlyMap<string, Option>;

	/**
	 * Report each unmatched option as one unknown token,
	 * without splitting it at `=` or into short-option groups.
	 */
	readonly exactOnly?: boolean;
};

type Source = {
	readonly raw: string;

	/** Index of `raw` in the scanned `args` */
	readonly index: number;
};

type Located = Source & {

	/** UTF-16 offset in `raw` where the option name starts */
	readonly offset: number;

	/** The option as written, with dashes (`--name`, or `-n` from a `-vn` group) */
	readonly spelling: string;
};

export type Token =
	| Source & { readonly kind: 'argument' }
	| Source & { readonly kind: 'end' }
	| Located & {
		readonly kind: 'unknown';

		/** Text after `=`, or `undefined` when no `=` follows the spelling */
		readonly value: string | undefined;
	}
	| Located & {
		readonly kind: 'switch';
		readonly name: string;

		/** Text after `=`, or `undefined` when no `=` follows the spelling */
		readonly value: string | undefined;
	}
	| Located & {
		readonly kind: 'value';
		readonly name: string;

		/** `undefined` when the option is last or followed by `--` */
		readonly value: string | undefined;

		/**
		 * `index` for a value attached to the option's own token,
		 * `index + 1` for the next token, `undefined` when missing.
		 */
		readonly valueIndex: number | undefined;
	};

/**
 * The single spelling at the start of an option token, or `undefined`
 * when the token is a short-option group.
 */
const resolveSpelling = (
	{ options, exactOnly }: Grammar,
	raw: string,
) => {
	const exact = options.get(raw);
	if (exact !== undefined || exactOnly) {
		return {
			option: exact,
			end: raw.length,
		};
	}

	// An assignment needs at least one character after the first dash.
	const equals = raw.indexOf('=', 2);
	const end = equals === -1 ? raw.length : equals;
	const option = equals === -1 ? undefined : options.get(raw.slice(0, equals));
	if (option !== undefined || raw[1] === '-') {
		return {
			option,
			end,
		};
	}
};

/**
 * The required value of the option whose spelling ends at `end` in `args[index]`.
 * Reads the next token only when nothing is attached.
 */
const takeValue = (
	args: readonly string[],
	index: number,
	end: number,
) => {
	const raw = args[index];
	if (end < raw.length) {
		return {
			value: raw.slice(raw[end] === '=' ? end + 1 : end),
			valueIndex: index,
		};
	}

	const next = index + 1 < args.length ? args[index + 1] : undefined;
	const value = next === '--' ? undefined : next;
	return {
		value,
		valueIndex: value === undefined ? undefined : index + 1,
	};
};

/**
 * Tokenizes `args` lazily without converting values or mutating `args`.
 * A consumer can stop at a command boundary and scan the rest from
 * `token.index + 1` with another grammar; every index stays relative to `args`.
 */
export function* scan(
	args: readonly string[],
	grammar: Grammar,
	start = 0,
): Generator<Token, void, undefined> {
	for (let index = start; index < args.length; index += 1) {
		const raw = args[index];

		if (raw === '--') {
			yield {
				kind: 'end',
				raw,
				index,
			};
			return;
		}

		if (raw.length < 2 || raw[0] !== '-') {
			yield {
				kind: 'argument',
				raw,
				index,
			};
			continue;
		}

		// `undefined` for a group of one-code-point short options
		const single = resolveSpelling(grammar, raw);

		for (let offset = raw[1] === '-' ? 2 : 1; offset < raw.length;) {
			const end = single
				? single.end
				: offset + (raw.codePointAt(offset)! > 0xFF_FF ? 2 : 1);
			const spelling = single
				? raw.slice(0, end)
				: `-${raw.slice(offset, end)}`;
			const option = single ? single.option : grammar.options.get(spelling);
			const inline = raw[end] === '=';

			if (option?.takesValue) {
				const { value, valueIndex } = takeValue(args, index, end);
				yield {
					kind: 'value',
					raw,
					index,
					offset,
					spelling,
					name: option.name,
					value,
					valueIndex,
				};

				// Skip the next token when it was consumed as the value
				index = valueIndex ?? index;
				break;
			}

			const value = inline ? raw.slice(end + 1) : undefined;
			yield option === undefined
				? {
					kind: 'unknown',
					raw,
					index,
					offset,
					spelling,
					value,
				}
				: {
					kind: 'switch',
					raw,
					index,
					offset,
					spelling,
					name: option.name,
					value,
				};

			if (single || inline) {
				break;
			}
			offset = end;
		}
	}
}
