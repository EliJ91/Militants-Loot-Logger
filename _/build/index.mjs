// Local Windows launcher shim.
process.env.NODE_ENV = 'development';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
require('../src/index.js');
