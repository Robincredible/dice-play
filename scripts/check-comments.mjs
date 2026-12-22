// Checks the project rule that every function says what it does: each named function needs a
// comment right above it (// or /** */), and each file starts with a comment saying what it's for.
// Uses the TypeScript compiler's own parser, so it reads the code the same way the compiler does.
//
//   node scripts/check-comments.mjs   lists every function without a comment, exit 1 if any
//
// "Named function" means: function declarations, classes, class methods, constructors and getters/setters,
// and consts/lets that hold an arrow function or function expression. Inline callbacks (the
// function passed to .map() or addEventListener) don't need one: the line they're on says it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FOLDERS = ['src', 'test', 'scripts', 'site'];

/** Every .ts, .mjs and .js file under a folder (skipping .d.ts type-only files). */
function sourceFiles(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && e.name !== 'dist') out.push(...sourceFiles(p));
    else if (/\.(ts|mjs|js)$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** Whether a comment ends just above the node (blank lines allowed, other code not). */
function hasComment(node, text) {
  return (ts.getLeadingCommentRanges(text, node.getFullStart()) || []).length > 0;
}

/** The name a function is known by, for the report. */
function nameOf(node) {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text;
  if (ts.isConstructorDeclaration(node)) return 'constructor';
  return node.name?.getText() || '(anonymous)';
}

/** Finds the named functions in one file that have no comment: [{ line, name }]. */
export function missingComments(file) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const missing = [];
  // The file itself starts with a comment saying what it's for.
  if (!/^\s*(\/\/|\/\*)/.test(text)) missing.push({ line: 1, name: '(the file)' });
  // Notes a function without a comment and the line it starts on.
  const report = (node, name) => missing.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, name });
  // Looks at a node and everything inside it.
  const visit = (node) => {
    if ((ts.isFunctionDeclaration(node) && node.body) || ts.isMethodDeclaration(node) || ts.isGetAccessor(node) || ts.isSetAccessor(node)
      || (ts.isConstructorDeclaration(node) && node.body) || (ts.isClassDeclaration(node) && node.name)) {
      if (!hasComment(node, text)) report(node, nameOf(node));
    } else if (ts.isVariableStatement(node)) {
      for (const d of node.declarationList.declarations) {
        const init = d.initializer;
        if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) && !hasComment(node, text)) report(d, nameOf(d));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return missing;
}

// Run from the command line: check every folder and list what's missing.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let count = 0;
  for (const folder of FOLDERS) {
    const dir = path.join(root, folder);
    if (!fs.existsSync(dir)) continue;
    for (const file of sourceFiles(dir)) {
      for (const m of missingComments(file)) {
        console.log(`${path.relative(root, file)}:${m.line}  ${m.name}  needs a comment saying what it does and how`);
        count++;
      }
    }
  }
  if (count) {
    console.error(`\n${count} function${count > 1 ? "s" : ""} or file without a comment. Every function gets one (see CLAUDE.md).`);
    process.exit(1);
  }
  console.log('Every function has a comment.');
}
