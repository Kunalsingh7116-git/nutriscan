// React Router uses the standard encoding APIs, missing in the Jest DOM.
const { TextEncoder, TextDecoder } = require('node:util');
Object.assign(global, { TextEncoder, TextDecoder });
