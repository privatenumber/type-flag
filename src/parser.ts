import { scan, type Option, type Token } from './scan.ts';
import { flagNameToKebab } from './flag-name-to-kebab.ts';

type Converter = ((value: string) => unknown) & { readonly '~standard'?: never };
type Input = Converter | readonly [Converter];
type Config = {
	readonly type: Input;
	readonly alias?: string;
	readonly default?: string | number | boolean | null | (() => unknown);
};
type Definition = Input | Config;
export type Schema = Record<string, Definition>;

type Output<Type> = Type extends readonly [infer Item extends Converter]
	? ReturnType<Item>[]
	: Type extends Converter ? ReturnType<Type> : never;

type InputOf<Flag> = Flag extends Config ? Flag['type'] : Flag;
type DefaultOf<Flag> = Flag extends { default: infer Fallback }
	? Fallback extends () => infer Value ? Value : Fallback
	: never;

type RequiredNames<Flags extends Schema> = {
	[Name in keyof Flags]: Flags[Name] extends { default: unknown }
		? Name : InputOf<Flags[Name]> extends readonly [Converter] ? Name : never;
}[keyof Flags];

type Parsed<Flags extends Schema> = {
	[Name in RequiredNames<Flags>]: Output<InputOf<Flags[Name]>> | DefaultOf<Flags[Name]>;
} & {
	[Name in Exclude<keyof Flags, RequiredNames<Flags>>]?: Output<InputOf<Flags[Name]>>;
};

export type Prepared<Flags extends Schema> = {
	readonly options: ReadonlyMap<string, Field>;
	readonly defaults: readonly Field[];
	readonly schema: Flags;
};

type Field = Option & {
	readonly convert: Converter;
	readonly multiple: boolean;
	readonly fallback: Config['default'];
};

const isShort = (name: string) => /^.$/u.test(name);

const parseBoolean = (value: string) => {
	if (value === 'true') {
		return true;
	}
	if (value === 'false') {
		return false;
	}
	throw new TypeError('Expected true or false');
};

const prepareField = (name: string, definition: Definition) => {
	const config: Config = typeof definition === 'object' && 'type' in definition
		? definition
		: { type: definition };
	const { type, alias } = config;
	if (alias !== undefined && (!isShort(alias) || /[-=\s]/u.test(alias))) {
		throw new TypeError(`Invalid alias for ${name}: ${alias}`);
	}
	const multiple = typeof type !== 'function';
	const convert = multiple ? type[0] : type;
	return {
		name,
		alias,
		convert: convert === Boolean ? parseBoolean : convert,
		multiple,
		takesValue: convert !== Boolean,
		fallback: config.default,
	};
};

export const prepareFlags = <const Flags extends Schema>(schema: Flags): Prepared<Flags> => {
	const options = new Map<string, Field>();
	const defaults: Field[] = [];
	const register = (spelling: string, field: Field) => {
		if (options.has(spelling)) {
			throw new TypeError(`Duplicate option: ${spelling}`);
		}
		options.set(spelling, field);
	};

	for (const [name, definition] of Object.entries(schema)) {
		if (!name || /^-|[\s=]/u.test(name)) {
			throw new TypeError(`Invalid option name: ${name}`);
		}
		const field = prepareField(name, definition);
		if (isShort(name)) {
			register(`-${name}`, field);
		} else {
			register(`--${name}`, field);
			const kebab = flagNameToKebab(name);
			if (kebab !== name) {
				register(`--${kebab}`, field);
			}
		}
		if (field.alias !== undefined) {
			register(`-${field.alias}`, field);
		}
		if (field.multiple || field.fallback !== undefined) {
			defaults.push(field);
		}
	}
	return {
		schema,
		options,
		defaults,
	};
};

type Known = Extract<Token, { name: string }>;

const convertValue = (token: Known, convert: Converter) => {
	const { value } = token;
	if (token.kind === 'switch') {
		return convert(value ?? 'true');
	}
	if (value === undefined) {
		throw new TypeError('Missing value');
	}
	const result = convert(value);
	if (convert === Number && (!value.trim() || !Number.isFinite(result))) {
		throw new TypeError('Expected a finite number');
	}
	return result;
};

const assign = (flags: Record<string, unknown>, field: Field, token: Known) => {
	const { name } = field;
	try {
		const value = convertValue(token, field.convert);
		if (field.multiple) {
			((flags[name] ??= []) as unknown[]).push(value);
		} else {
			flags[name] = value;
		}
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw Object.assign(new TypeError(`${token.spelling}: ${message}`, { cause: error }), { token });
	}
};

export const parseTokens = <Flags extends Schema>(
	grammar: Prepared<Flags>,
	args: readonly string[],
	tokens: Iterable<Token> = scan(args, grammar),
) => {
	const flags: Record<string, unknown> = Object.create(null);
	const positionals: string[] = [];
	const unknown: Extract<Token, { kind: 'unknown' }>[] = [];
	let rest: string[] = [];
	for (const token of tokens) {
		switch (token.kind) {
			case 'argument': {
				positionals.push(token.raw);
				break;
			}
			case 'end': {
				rest = args.slice(token.index + 1);
				break;
			}
			case 'unknown': {
				unknown.push(token);
				break;
			}
			default: {
				assign(flags, grammar.options.get(token.spelling)!, token);
			}
		}
	}
	for (const { name, fallback } of grammar.defaults) {
		if (!Object.hasOwn(flags, name)) {
			flags[name] = typeof fallback === 'function'
				? fallback()
				: (fallback === undefined ? [] : fallback);
		}
	}
	return {
		flags: flags as { [Name in keyof Parsed<Flags>]: Parsed<Flags>[Name] },
		positionals,
		rest,
		unknown,
	};
};

export const createParser = <const Flags extends Schema>(schema: Flags) => {
	const grammar = prepareFlags(schema);
	return (args: readonly string[]) => parseTokens(grammar, args);
};

export const typeFlag = <const Flags extends Schema>(schema: Flags, args: readonly string[]) => (
	createParser(schema)(args)
);
