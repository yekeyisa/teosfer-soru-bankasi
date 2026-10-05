'use strict';

const upstream = require('./upstream.cjs');
const MAX_DEPTH = 64;
const MAX_LENGTH = 65536;
const MAX_NODES = 131072;

function reject(message) {
  const error = new RangeError(message);
  error.code = 'TEOSFER_BRACES_LIMIT';
  throw error;
}

// Run before every upstream parser or recursive AST walker.
// Limits cannot be increased through caller-supplied options.
function validate(input) {
  if (typeof input === 'string') {
    if (input.length > MAX_LENGTH) reject('Brace pattern exceeds the safe length limit');
    let openingDelimiters = 0;
    for (const character of input) {
      // Conservative bound includes escaped/quoted delimiters as well.
      // A delimiter cannot bypass the limit by changing parser options.
      if (character === '{' || character === '(' || character === '[') {
        if (++openingDelimiters > MAX_DEPTH) reject('Brace pattern exceeds the safe delimiter limit');
      }
    }
    return;
  }
  if (!input || typeof input !== 'object') return;
  const stack = [{ node: input, depth: 0 }];
  const visited = new WeakSet();
  let count = 0;
  while (stack.length) {
    const { node, depth } = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (depth > MAX_DEPTH) reject('Brace AST exceeds the safe nesting limit');
    if (visited.has(node)) reject('Brace AST contains repeated or cyclic child nodes');
    visited.add(node);
    if (++count > MAX_NODES) reject('Brace AST exceeds the safe node limit');
    if (Array.isArray(node.nodes)) {
      for (const child of node.nodes) stack.push({ node: child, depth: depth + 1 });
    }
  }
}

const hardened = (input, options) => {
  if (Array.isArray(input)) {
    for (const pattern of input) validate(pattern);
  } else {
    validate(input);
  }
  return upstream(input, options);
};

for (const method of ['parse', 'stringify', 'compile', 'expand', 'create']) {
  hardened[method] = (input, options) => {
    validate(input);
    return upstream[method](input, options);
  };
}

module.exports = hardened;
