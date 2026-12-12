type Option = {
    readonly name: string;
    readonly takesValue?: boolean;
};
type Grammar = {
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
type Token = Source & {
    readonly kind: 'argument';
} | Source & {
    readonly kind: 'end';
} | Located & {
    readonly kind: 'unknown';
    /** Text after `=`, or `undefined` when no `=` follows the spelling */
    readonly value: string | undefined;
} | Located & {
    readonly kind: 'switch';
    readonly name: string;
    /** Text after `=`, or `undefined` when no `=` follows the spelling */
    readonly value: string | undefined;
} | Located & {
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
 * Tokenizes `args` lazily without converting values or mutating `args`.
 * A consumer can stop at a command boundary and scan the rest from
 * `token.index + 1` with another grammar; every index stays relative to `args`.
 */
declare function scan(args: readonly string[], grammar: Grammar, start?: number): Generator<Token, void, undefined>;

type Converter = ((value: string) => unknown) & {
    readonly '~standard'?: never;
};
type Input = Converter | readonly [Converter];
type Config = {
    readonly type: Input;
    readonly alias?: string;
    readonly default?: string | number | boolean | null | (() => unknown);
};
type Definition = Input | Config;
type Schema = Record<string, Definition>;
type Output<Type> = Type extends readonly [infer Item extends Converter] ? ReturnType<Item>[] : Type extends Converter ? ReturnType<Type> : never;
type InputOf<Flag> = Flag extends Config ? Flag['type'] : Flag;
type DefaultOf<Flag> = Flag extends {
    default: infer Fallback;
} ? Fallback extends () => infer Value ? Value : Fallback : never;
type RequiredNames<Flags extends Schema> = {
    [Name in keyof Flags]: Flags[Name] extends {
        default: unknown;
    } ? Name : InputOf<Flags[Name]> extends readonly [Converter] ? Name : never;
}[keyof Flags];
type Parsed<Flags extends Schema> = {
    [Name in RequiredNames<Flags>]: Output<InputOf<Flags[Name]>> | DefaultOf<Flags[Name]>;
} & {
    [Name in Exclude<keyof Flags, RequiredNames<Flags>>]?: Output<InputOf<Flags[Name]>>;
};
type Prepared<Flags extends Schema> = {
    readonly options: ReadonlyMap<string, Field>;
    readonly defaults: readonly Field[];
    readonly schema: Flags;
};
type Field = Option & {
    readonly convert: Converter;
    readonly multiple: boolean;
    readonly fallback: Config['default'];
};
declare const prepareFlags: <const Flags extends Schema>(schema: Flags) => Prepared<Flags>;
declare const parseTokens: <Flags extends Schema>(grammar: Prepared<Flags>, args: readonly string[], tokens?: Iterable<Token>) => {
    flags: { [Name in keyof Parsed<Flags>]: Parsed<Flags>[Name]; };
    positionals: string[];
    rest: string[];
    unknown: ({
        readonly raw: string;
        readonly index: number;
    } & {
        readonly offset: number;
        readonly spelling: string;
    } & {
        readonly kind: "unknown";
        readonly value: string | undefined;
    })[];
};
declare const createParser: <const Flags extends Schema>(schema: Flags) => (args: readonly string[]) => {
    flags: { [Name in keyof Parsed<Flags>]: Parsed<Flags>[Name]; };
    positionals: string[];
    rest: string[];
    unknown: ({
        readonly raw: string;
        readonly index: number;
    } & {
        readonly offset: number;
        readonly spelling: string;
    } & {
        readonly kind: "unknown";
        readonly value: string | undefined;
    })[];
};
declare const typeFlag: <const Flags extends Schema>(schema: Flags, args: readonly string[]) => {
    flags: { [Name in keyof Parsed<Flags>]: Parsed<Flags>[Name]; };
    positionals: string[];
    rest: string[];
    unknown: ({
        readonly raw: string;
        readonly index: number;
    } & {
        readonly offset: number;
        readonly spelling: string;
    } & {
        readonly kind: "unknown";
        readonly value: string | undefined;
    })[];
};

/** Convert a schema key such as `apiURL` to its CLI spelling `api-url`. */
declare const flagNameToKebab: (name: string) => string;

declare const withNegation: <Flags extends Schema>(grammar: Prepared<Flags>) => Prepared<Flags>;

/**
 * Standard Schema (https://standardschema.dev) support: the vendored v1 spec
 * types plus the runtime helpers type-flag uses to detect and adapt schemas.
 * The spec is vendored rather than depended on to keep type-flag zero-dependency.
 */
/**
 * Minimal vendored subset of the Standard Schema spec, v1. Mirrors
 * `@standard-schema/spec`. Kept byte-compatible with upstream, which relies on a
 * namespace merged with an interface of the same name, so the conflicting
 * stylistic rules are disabled here.
 */
declare namespace StandardSchemaV1 {
    interface Props<Input = unknown, Output = Input> {
        readonly version: 1;
        readonly vendor: string;
        readonly validate: (value: unknown) => Result<Output> | Promise<Result<Output>>;
        readonly types?: Types<Input, Output> | undefined;
    }
    type Result<Output> = SuccessResult<Output> | FailureResult;
    interface SuccessResult<Output> {
        readonly value: Output;
        readonly issues?: undefined;
    }
    interface FailureResult {
        readonly issues: ReadonlyArray<Issue>;
    }
    interface Issue {
        readonly message: string;
        readonly path?: ReadonlyArray<PropertyKey | PathSegment> | undefined;
    }
    interface PathSegment {
        readonly key: PropertyKey;
    }
    interface Types<Input = unknown, Output = Input> {
        readonly input: Input;
        readonly output: Output;
    }
    type InferOutput<Schema extends StandardSchemaV1> = NonNullable<Schema['~standard']['types']>['output'];
}
interface StandardSchemaV1<Input = unknown, Output = Input> {
    readonly '~standard': StandardSchemaV1.Props<Input, Output>;
}
/**
 * Adapt a Standard Schema (Zod, Valibot, ArkType, ...) into a parser function.
 *
 * Flag parsing is synchronous, so schemas that validate asynchronously throw.
 * On validation failure, throws the first issue's message.
 */
declare const schemaToParser: <Output>(schema: StandardSchemaV1<unknown, Output>) => (value: string) => Output;

export { StandardSchemaV1, createParser, flagNameToKebab, parseTokens, prepareFlags, scan, schemaToParser, typeFlag, withNegation };
export type { Grammar, Option, Prepared, Schema, Token };
