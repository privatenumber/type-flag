/**
 * This example demonstrates how to count the number of flags
 *
 * Usage:
 * $ node --conditions=development ./examples/count-flags.ts -vvv
 */

import process from 'node:process';
import { typeFlag } from '#type-flag';

const parsed = typeFlag({
	verbose: {
		type: [Boolean],
		alias: 'v',
	},
}, process.argv.slice(2));

console.log(parsed.flags.verbose.length);
