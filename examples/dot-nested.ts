/**
 * This example demonstrates how a dot-nested object can be created
 *
 * Usage:
 * $ node --conditions=development ./examples/dot-nested.ts --env.TOKEN=123 --env.CI
 */

import process from 'node:process';
import { typeFlag } from '#type-flag';

const parsed = typeFlag({
	'env.TOKEN': String,
	'env.CI': Boolean,
}, process.argv.slice(2));

const environment = {
	TOKEN: parsed.flags['env.TOKEN'],
	CI: parsed.flags['env.CI'],
};

console.log(environment);
