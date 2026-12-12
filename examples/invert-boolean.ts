/**
 * This example demonstrates how to invert a boolean flag
 *
 * Usage:
 * $ node --conditions=development ./examples/invert-boolean.ts --no-boolean
 */

import process from 'node:process';
import { parseTokens, prepareFlags, withNegation } from '#type-flag';

const grammar = withNegation(prepareFlags({ boolean: Boolean }));
const parsed = parseTokens(grammar, process.argv.slice(2));

console.log(parsed.flags.boolean);
