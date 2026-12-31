// Joins the modules into dist/paperball.js, the demo with everything inlined into dist/demo.html, which opens with a double
// click, and dist/any-page.js, which works on any page it is run on.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n'); // Git may have changed them on Windows
const order = ['maths', 'hide', 'sketch', 'sheet', 'crease', 'sound', 'reel', 'capture', 'stage', 'flight', 'traffic', 'dent', 'ball', 'heap', 'gap', 'basket'];

const WORKER = "new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })";
const aside = ['maths', 'sheet', 'sound', 'reel']; // these run in other threads as well, which get them as text, for one file has no second one to load

function wrap(name, path = `src/${name}.js`) {
  const names = [], needs = [], code = read(path);
  if ((name === 'reel') !== code.includes(WORKER)) throw new Error('reel.js no longer starts its threads in the way this script knows');
  const body = code
    .replace(WORKER, 'new Worker(URL.createObjectURL(new Blob([`const maths=(${maths_make})();(${reel_make})((${sheet_make})(maths),(${sound_make})(maths)).serve(self)`])))')
    .replace(/^import \{(.+?)\} from '\.\/(\w+)\.js';$/gm, (_, list, from) => { needs.push(`${from}_`); return `const {${list}} = ${from}_;`; })
    .replace(/^export ((?:async )?(?:function\*?|class|const) (\w+))/gm, (_, declaration, id) => { names.push(id); return declaration; });
  if (/^(import|export) /m.test(body)) throw new Error(`${name}.js uses a form of import or export this script does not know`);
  const made = `(${needs.join(', ')}) => {\n${body}\nreturn { ${names.join(', ')} };\n}`;
  return aside.includes(name) ? `const ${name}_make = ${made};\nconst ${name}_ = ${name}_make(${needs.join(', ')});\n` : `const ${name}_ = (${made.replace(/^\(.*?\)/, '()')})();\n`;
}

const library = `${order.map(name => wrap(name)).join('\n')}\nexport const { crumple, prepare } = ball_, { wastebasket } = basket_;\n`;
mkdirSync(new URL('dist', import.meta.url), { recursive: true });
copyFileSync(new URL('src/index.d.ts', import.meta.url), new URL('dist/paperball.d.ts', import.meta.url));

/** Takes out what only people need: comments, indentation, spaces. Everything else stays as it is, names included. */
function squeeze(code) {
  const token = /\/\*[\s\S]*?\*\/|\/\/.*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\s+|[\w$]+|[^\w$\s]/y;
  const regex = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y;
  let out = '', gap = '', at = 0;
  const put = text => {
    const a = out.at(-1) ?? '', b = text[0];
    if (gap === '\n' && !/[{([,;\n]/.test(a) && !/[})\],;.?:]/.test(b)) out += '\n';
    else if (gap && ((/[\w$]/.test(a) && /[\w$]/.test(b)) || (a === b && /[+-]/.test(a)))) out += ' ';
    out += text;
    gap = '';
  };
  /** A template from its first ` to its last, with whatever code stands in it. */
  const template = () => {
    let text = '`';
    for (at++; code[at] !== '`';) {
      if (code[at] === '\\') { text += code.slice(at, at += 2); continue; }
      if (code[at] !== '$' || code[at + 1] !== '{') { text += code[at++]; continue; }
      const outside = [out, gap];
      out = ''; gap = ''; at += 2;
      run(true);
      text += `\${${out}}`;
      [out, gap] = outside;
    }
    at++;
    if (text.startsWith('`#version')) text = text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '').replace(/ *([=+*/<>?:,;(){}-]) */g, '$1');
    return `${text.replace(/\s*\n\s*/g, '\n')}\``;
  };
  function run(inside) {
    for (let depth = 0; at < code.length;) {
      if (code[at] === '`') { put(template()); continue; }
      // After a value a slash divides, anywhere else it begins a pattern.
      if (code[at] === '/' && !/[/*]/.test(code[at + 1]) && (!out || /[^\w$)\]}]$/.test(out) || /\b(return|typeof|case)$/.test(out))) { regex.lastIndex = at; const [found] = regex.exec(code); at += found.length; put(found); continue; }
      token.lastIndex = at;
      const [found] = token.exec(code);
      if (inside && found === '}' && !depth--) { at++; return; }
      if (inside && found === '{') depth++;
      at += found.length;
      if (/^\s/.test(found)) gap = found.includes('\n') || gap === '\n' ? '\n' : ' ';
      else if (!/^\/[/*]/.test(found)) put(found);
    }
  }
  run();
  return out;
}

const { version } = JSON.parse(read('package.json')), small = `/*! paperball ${version}, Copyright (c) 2026 KunyQi, SPDX-License-Identifier: LicenseRef-MITNC-1.1, https://github.com/KunyQi/paperball */\n${squeeze(library)}\n`;
writeFileSync(new URL('dist/paperball.js', import.meta.url), small);

const uses = "import { wastebasket } from './src/index.js';\nimport { show } from './src/hide.js';", script = read('any-page.js');
if (!script.includes(uses)) throw new Error(`any-page.js no longer begins with\n${uses}`);
const anywhere = squeeze(`(() => {\nif (window.paperball) return void window.paperball.leave();\n${library.replace('export const', 'const')}\n${script.replace(uses, 'const { show } = hide_;')}\n})();`);
writeFileSync(new URL('dist/any-page.js', import.meta.url), anywhere);
const bookmark = `javascript:${anywhere.replace(/[%"#&<>\n\\`]/g, encodeURIComponent)}`;

const page = read('index.html');
const inline = [
  ["const bookmark = '';", `const bookmark = ${JSON.stringify(bookmark)};`],
  ["import { crumple, wastebasket } from './src/index.js';", small.replace('export const', 'const')],
  ["import { dice, kinds, mail } from './widgets.js';", `${wrap('widgets', 'widgets.js')}const { dice, kinds, mail } = widgets_;`],
  ["import { ACTS, BACKS, back, stage } from './clear.js';", `${wrap('clear', 'clear.js')}const { ACTS, BACKS, back, stage } = clear_;`],
];
for (const [line] of inline) if (!page.includes(line)) throw new Error(`index.html no longer has the line ${line}`);
writeFileSync(new URL('dist/demo.html', import.meta.url), inline.reduce((text, [line, code]) => text.replace(line, () => code), page));
console.log(`dist/paperball.js ${small.length} bytes, ${gzipSync(small).length} gzipped\ndist/any-page.js ${anywhere.length} bytes, ${bookmark.length} as a bookmark`);
