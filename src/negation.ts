import type { Prepared, Schema } from './parser.ts';

export const withNegation = <Flags extends Schema>(grammar: Prepared<Flags>): Prepared<Flags> => {
	const options = new Map(grammar.options);
	for (const [spelling, field] of grammar.options) {
		if (!field.takesValue && spelling.startsWith('--')) {
			const negative = `--no-${spelling.slice(2)}`;
			if (!options.has(negative)) {
				options.set(negative, {
					...field,
					convert: value => !field.convert(value),
				});
			}
		}
	}
	return {
		...grammar,
		options,
	};
};
