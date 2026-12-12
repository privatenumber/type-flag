/**
 * This example demonstrates how to create a custom type
 *
 * Usage:
 * $ node --conditions=development ./examples/custom-type.ts --size medium
 */

import process from 'node:process';
import { typeFlag } from '#type-flag';

const possibleSizes = ['small', 'medium', 'large'] as const;

const parseSize = (size: string) => {
	const match = possibleSizes.find(value => value === size);
	if (!match) {
		throw new Error(`Invalid size: "${size}"`);
	}

	return match;
};

const parsed = typeFlag({
	size: parseSize,
}, process.argv.slice(2));

console.log(parsed.flags);
