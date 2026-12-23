// Reads every screen file with the TypeScript parser and lists each control and each component use.
import ts from 'typescript'; import fs from 'node:fs'; import path from 'node:path';
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === 'node_modules' || e.name === 'dist' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx$/.test(e.name) && !/\.test\./.test(e.name) ? [path.join(d, e.name)] : []);
const files = [...walk('packages/ui/src'), ...walk('apps/web/src')].map((f) => f.replaceAll('\\', '/'));
const CONTROL = /^(Button|Input|Input\.\w+|Select|Checkbox|Radio|Radio\.\w+|Switch|Segmented|SegmentedControl|Tabs|DatePicker|TimePicker|AutoComplete|Upload|PopoverMenu|OverflowMenu|ContextMenu|PinToggle|TextField|FloatButton|button|input|select|textarea|a)$/;
export const controls = [], uses = {}, defs = [];
const text = (n) => n.children?.map((c) => ts.isJsxText(c) ? c.text.trim() : ts.isJsxExpression(c) && c.expression && ts.isStringLiteralLike(c.expression) ? c.expression.text : ts.isJsxElement(c) ? text(c) : '').filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 80) ?? '';
for (const f of files) {
  const sf = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const module = f.includes('apps/web') ? 'web-app' : f.split('/')[3].replace(/\.tsx$/, '');
  const visit = (n) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const name = n.tagName.getText(sf);
      if (/^[A-Z]/.test(name)) { uses[name] ??= { count: 0, files: new Set() }; uses[name].count += 1; uses[name].files.add(f); }
      if (CONTROL.test(name)) {
        const at = {}; for (const a of n.attributes.properties) if (ts.isJsxAttribute(a)) at[a.name.getText(sf)] = a.initializer ? (ts.isStringLiteral(a.initializer) ? a.initializer.text : a.initializer.getText(sf).slice(1, -1)) : 'true';
        const handlers = Object.keys(at).filter((k) => /^on[A-Z]/.test(k)); const label = ts.isJsxOpeningElement(n) ? text(n.parent) : '';
        controls.push({ module, type: name, label: label || at.label || at.placeholder || '', aria: at['aria-label'] ?? '', testid: at['data-testid'] ?? '', variant: at.variant ?? at.type ?? '', handlers: handlers.join(' '), file: f, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 });
      }
    }
    if ((ts.isFunctionDeclaration(n) || ts.isVariableStatement(n)) && n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) for (const nm of ts.isFunctionDeclaration(n) ? [n.name?.text] : n.declarationList.declarations.map((d) => d.name.getText(sf))) if (nm && /^[A-Z][a-z]/.test(nm)) defs.push({ name: nm, file: f, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 });
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
if (process.argv[1]?.endsWith('scan.mjs')) { console.log(files.length, 'files', controls.length, 'controls', defs.length, 'exports'); const by = {}; for (const c of controls) by[c.type] = (by[c.type] ?? 0) + 1; console.log(by); console.log('native', controls.filter((c) => /^[a-z]/.test(c.type)).map((c) => `${c.type} ${c.file.split('/').pop()}:${c.line}`).join(', ')); console.log(defs.map((d) => `${d.name}:${uses[d.name]?.count ?? 0}`).join(' ')); }
