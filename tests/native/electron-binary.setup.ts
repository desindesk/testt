import { createRequire } from 'node:module';
import path from 'node:path';

/**
 * Electron downloads its binary on first use, not during npm ci. Native test files run in
 * parallel, so without this each would start its own download and they can corrupt each other.
 * Resolving the package once here downloads it before any test file loads.
 */
export default function setup() {
  createRequire(path.resolve(process.cwd(), 'package.json'))('electron');
}
