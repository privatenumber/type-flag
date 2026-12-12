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
			spelling: raw,
		};
	}

	// An assignment needs at least one character after the first dash.
	const equals = raw.indexOf('=', 2);
	const spelling = equals === -1 ? raw : raw.slice(0, equals);
	const option = equals === -1 ? undefined : options.get(spelling);
	if (option !== undefined || raw[1] === '-') {
		return {
			option,
			spelling,
		};
	}
};

const resolvePart = (
	raw: string,
	offset: number,
	options: Grammar['options'],
	single: ReturnType<typeof resolveSpelling>,
) => {
	const end = single
		? single.spelling.length
		: offset + (raw.codePointAt(offset)! > 0xFF_FF ? 2 : 1);
	const spelling = single ? single.spelling : `-${raw.slice(offset, end)}`;
	const option = single ? single.option : options.get(spelling);
	let attached: string | undefined;
	if (raw[end] === '=') {
		attached = raw.slice(end + 1);
	} else if (option?.takesValue && end < raw.length) {
		attached = raw.slice(end);
	}
	return {
		end,
		spelling,
		option,
		attached,
	};
};

/** Reads the next token only when nothing is attached. */
const takeValue = (
	args: readonly string[],
	index: number,
	attached: string | undefined,
) => {
	if (attached !== undefined) {
		return {
			value: attached,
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
			const {
				end, spelling, option, attached,
			} = resolvePart(raw, offset, grammar.options, single);

			if (option?.takesValue) {
				const { value, valueIndex } = takeValue(args, index, attached);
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

			yield option === undefined
				? {
					kind: 'unknown',
					raw,
					index,
					offset,
					spelling,
					value: attached,
				}
				: {
					kind: 'switch',
					raw,
					index,
					offset,
					spelling,
					name: option.name,
					value: attached,
				};

			if (single || attached !== undefined) {
				break;
			}
			offset = end;
		}
	}
}
