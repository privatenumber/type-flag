// Split lower-to-upper transitions and the last capital of an acronym
// before a lowercase letter. Keep combining marks with the preceding letter.
const kebabPattern = /(?<=[\p{Lowercase}\p{N}]\p{M}*)(?=[\p{Uppercase}\p{Lt}])|(?<=[\p{Uppercase}\p{Lt}]\p{M}*)(?=[\p{Uppercase}\p{Lt}]\p{M}*\p{Lowercase})/gu;
const hasUpperCasePattern = /[\p{Uppercase}\p{Lt}]/u;

/** Convert a schema key such as `apiURL` to its CLI spelling `api-url`. */
export const flagNameToKebab = (name: string): string => (
	hasUpperCasePattern.test(name)
		? name.replaceAll(kebabPattern, '-').toLowerCase()
		: name.toLowerCase()
);
