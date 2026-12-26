#!/usr/bin/env node
// node kit/catalog/test.mjs: the catalog check passes on the real tree and fails on a seeded bad input, one or more per check.
// Most seeds change the catalog in memory; the type and aggregate seeds work on a temp copy of kit/. Nothing in the repo is changed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  REPO, AGGREGATE, loadCatalog, readKit, catalogProblems, schemaProblems, coverageProblems, propsProblems,
  defaultsProblems, partsProblems, exampleProblems, proseProblems, aggregateProblems,
} from './check.mjs';

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'orrery-catalog-test-')));
const real = loadCatalog();
const kit = readKit(real);
// A deep copy of the real catalog with one change. `change` gets the folder files by folder name.
const seeded = (change) => {
  const c = structuredClone(real);
  const byFolder = Object.fromEntries(c.map((f) => [f.folder, f.data]));
  change(byFolder);
  for (const f of c) f.text = JSON.stringify(f.data, null, 2);
  return c;
};
const has = (lines, re) => assert.ok(lines.some((l) => re.test(l)), `expected a line matching ${re}, got:\n${lines.join('\n') || '(none)'}`);
// A temp copy of the repo's kit/ and tsconfig.json, sharing node_modules, with one text change in one file.
function seededTree(name, file, from, to) {
  const root = path.join(tmp, name);
  fs.mkdirSync(root);
  fs.cpSync(path.join(REPO, 'kit'), path.join(root, 'kit'), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'tsconfig.json'), path.join(root, 'tsconfig.json'));
  fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(root, 'node_modules'), 'dir');
  if (file) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    assert.equal(text.split(from).length, 2, `${file} should hold ${from} exactly once`);
    fs.writeFileSync(path.join(root, file), text.replace(from, to));
  }
  return root;
}
const EM = String.fromCharCode(0x2014);

const tests = {
  'real tree: catalog:check passes'() {
    assert.deepEqual(catalogProblems(REPO, real), []);
  },

  'schema: format is only "uri-reference" on a string prop, and x-loads only with it'() {
    has(schemaProblems(seeded((f) => { f.button.components.Button.props.properties.disabled.format = 'uri-reference'; })), /Button\.props\.properties\.disabled\.format may only be "uri-reference", on a string prop$/);
    has(schemaProblems(seeded((f) => { f.image.components.Image.props.properties.alt.format = 'email'; })), /Image\.props\.properties\.alt\.format may only be "uri-reference"/);
    has(schemaProblems(seeded((f) => { f.image.components.Image.props.properties.alt['x-loads'] = true; })), /Image\.props\.properties\.alt\.x-loads may only be true, on a "uri-reference" prop$/);
    has(schemaProblems(seeded((f) => { delete f.image.components.Image.props.properties.src.format; delete f.image.components.Image.props.properties.src['x-loads']; })), /Image\.props\.properties\.src is named like an address/);
  },

  'schema: an unknown key on an entry fails, naming the entry and the key'() {
    const bad = schemaProblems(seeded((f) => { f.button.components.Button.variants = ['primary']; }));
    has(bad, /^catalog: kit\/button\/button\.catalog\.json Button has unknown key variants$/);
  },

  '[catalog-matches-kit] coverage: an export with no entry fails, and an entry for no export fails'() {
    const bad = coverageProblems(kit, seeded((f) => {
      delete f.button.components.IconButton;
      f.button.components.Link = structuredClone(f.button.components.Button);
    }));
    has(bad, /^catalog: kit\/index\.ts exports IconButton, which has no catalog entry$/);
    has(bad, /^catalog: kit\/button\/button\.catalog\.json Link is not a value export of kit\/index\.ts$/);
  },

  '[catalog-matches-kit] coverage: an entry in another folder\'s catalog fails, naming the folder it belongs in'() {
    const bad = coverageProblems(kit, seeded((f) => {
      f.field.components.IconButton = f.button.components.IconButton;
      delete f.button.components.IconButton;
    }));
    has(bad, /IconButton is declared in kit\/button\/, so its entry belongs in kit\/button\/button\.catalog\.json/);
  },

  '[catalog-matches-kit] props: an enum missing a value of the literal union fails, naming the prop and both lists'() {
    const bad = propsProblems(kit, seeded((f) => { f.button.components.Button.props.properties.variant.enum = ['primary', 'secondary']; }));
    has(bad, /Button\.props\.variant enum is primary, secondary, but the type allows primary, secondary, quiet$/);
  },

  '[catalog-matches-kit] props: a kit-owned prop left out fails, and a listed prop the type lacks fails'() {
    const bad = propsProblems(kit, seeded((f) => {
      const p = f.dialog.components.Dialog.parts.Trigger.props.properties;
      delete p.size;
      p.loading = { type: 'boolean', description: 'Not on the trigger.' };
    }));
    has(bad, /Dialog\.parts\.Trigger: kit-owned prop size \(declared under kit\/\) is not listed$/);
    has(bad, /Dialog\.parts\.Trigger\.props\.loading is listed, but the component's props type has no loading$/);
  },

  '[catalog-matches-kit] props: a union props type with no anyOf fails, and a wrong type fails'() {
    const bad = propsProblems(kit, seeded((f) => {
      delete f.button.components.IconButton.props.anyOf;
      f.button.components.Button.props.properties.loading.type = 'string';
    }));
    has(bad, /IconButton: the props type is a union whose members require different props \(\{aria-label,icon\} or \{aria-label,children\} or \{aria-labelledby,icon\} or \{aria-labelledby,children\}\); state it as props\.anyOf$/);
    has(bad, /Button\.props\.loading type is string, but the component's type is boolean/);
  },

  '[catalog-matches-kit] props: a library prop not marked x-from fails, and open is a real Dialog.Root prop'() {
    const bad = propsProblems(kit, seeded((f) => { delete f.dialog.components.Dialog.parts.Root.props.properties.open['x-from']; }));
    has(bad, /Dialog\.parts\.Root\.props\.open is not declared under kit\/; mark it "x-from": "ui-sdk"/);
    assert.ok(kit.exports.get('Dialog').parts.get('Root').names.has('open'), 'Dialog.Root has no open prop');
    const gone = propsProblems(kit, seeded((f) => { f.dialog.components.Dialog.parts.Popup.props.properties.returnFocus = { 'x-type': 'object', 'x-from': 'ui-sdk', description: 'No such prop.' }; }));
    has(gone, /Dialog\.parts\.Popup\.props\.returnFocus is listed, but the component's props type has no returnFocus$/);
  },

  '[catalog-matches-kit] props: a new variant added to the Button type fails catalog:check, naming the prop'() {
    const root = seededTree('variant', 'kit/button/Button.tsx', '"primary" | "secondary" | "quiet"', '"primary" | "secondary" | "quiet" | "danger"');
    const bad = catalogProblems(root);
    has(bad, /^catalog: kit\/button\/button\.catalog\.json Button\.props\.variant enum is primary, secondary, quiet, but the type allows primary, secondary, quiet, danger$/);
  },

  '[catalog-matches-kit] props: a UI SDK component passthrough resolves to its props; a misspelt one fails, and an unknown x-from fails, the retired library included'() {
    assert.ok(kit.passthrough.get('@ui-sdk/react/button#Button')?.props?.has('focusableWhenDisabled'), 'the UI SDK Button passthrough has no focusableWhenDisabled');
    const c = seeded((f) => { f.button.components.Button.passthrough = '@ui-sdk/react/button#Buton'; });
    has(propsProblems(readKit(c), c), /^catalog: kit\/button\/button\.catalog\.json Button\.passthrough @ui-sdk\/react\/button#Buton does not resolve: /);
    has(schemaProblems(seeded((f) => { f.button.components.Button.props.properties.disabled['x-from'] = 'radix'; })), /Button\.props\.properties\.disabled\.x-from may only be "ui-sdk"$/);
    has(schemaProblems(seeded((f) => { f.button.components.Button.props.properties.disabled['x-from'] = ['base', 'ui'].join('-'); })), /Button\.props\.properties\.disabled\.x-from may only be "ui-sdk"$/);
  },

  '[catalog-matches-kit] props: extends that names no entry, or a compound one with no props of its own, fails, and what it no longer lists is missing'() {
    const child = Object.entries(Object.assign({}, ...real.map((c) => c.data.components))).find(([, e]) => e.extends)?.[0];
    const to = (name) => propsProblems(kit, seeded((f) => { for (const d of Object.values(f)) if (d.components[child]) d.components[child].extends = name; }));
    assert.ok(child, 'no entry in the catalog extends another');
    for (const [name, why] of [['Nowhere', 'has no entry'], ['Dialog', 'has no props of its own'], ['', 'has no entry']]) {
      const bad = to(name);
      has(bad, new RegExp(`${child}\\.extends names ${name}, which ${why}$`));
      has(bad, new RegExp(`${child}: kit-owned prop \\w+ \\(declared under kit/\\) is not listed$`));
    }
  },

  '[catalog-matches-kit] props: className false on a part that takes className fails, and a missing false where it takes none fails'() {
    const bad = propsProblems(kit, seeded((f) => {
      const parts = f.dialog.components.Dialog.parts;
      parts.Title.className = false;
      delete parts.CloseIcon.className;
    }));
    has(bad, /Dialog\.parts\.Title says className: false, but the component takes className$/);
    has(bad, /Dialog\.parts\.CloseIcon: the component takes no className; say "className": false/);
  },

  '[catalog-matches-kit] props: a prop of several JSON types fails with a wrong anyOf branch enum, and as a single type'() {
    const bad = propsProblems(kit, seeded((f) => {
      f.field.components.Field.parts.Error.props.properties.match.anyOf[1].enum = ['valid', 'valueMissing'];
    }));
    has(bad, /Field\.parts\.Error\.props\.match anyOf string branch enum is valid, valueMissing, but the type allows valueMissing, /);
    const single = propsProblems(kit, seeded((f) => {
      const m = f.field.components.Field.parts.Error.props.properties.match;
      delete m.anyOf;
      m.type = 'boolean';
    }));
    has(single, /Field\.parts\.Error\.props\.match type is boolean, but the component's type is /);
  },

  '[catalog-matches-kit] defaults: a default that differs from the initializer fails, and an unstated one fails'() {
    const bad = defaultsProblems(kit, seeded((f) => {
      f.button.components.Button.props.properties.size.default = 's';
      delete f.dialog.components.Dialog.parts.CloseIcon.props.properties.label.default;
    }));
    has(bad, /Button\.props\.size\.default is "s", but the component defaults it to "m"$/);
    has(bad, /Dialog\.parts\.CloseIcon\.props\.label: the component defaults it to "Close"; state "default": "Close"$/);
  },

  '[catalog-matches-kit] parts: a missing part, an invented part and an inside that names no part fail'() {
    const bad = partsProblems(kit, seeded((f) => {
      const parts = f.dialog.components.Dialog.parts;
      parts.Footer = parts.Actions;
      delete parts.Actions;
      parts.Close.inside = ['Footer'];
    }));
    has(bad, /Dialog\.parts is missing Actions, a member of Dialog$/);
    has(bad, /Dialog\.parts\.Footer is not a member of Dialog/);
    has(bad, /Dialog\.parts\.Close\.inside names Footer, which is not a part of Dialog$/);
  },

  '[golden-example-valid] example: a missing component, a missing required part and a deep kit import fail'() {
    const file = 'kit/dialog/Dialog.example.tsx';
    const text = fs.readFileSync(path.join(REPO, file), 'utf8').replace('from "../index"', 'from "./Dialog"').replace(/<Dialog\.Title>[\s\S]*?<\/Dialog\.Title>/, '');
    const bad = exampleProblems(real, REPO, (f) => (f === file ? text : fs.readFileSync(path.join(REPO, f), 'utf8')));
    has(bad, /^catalog: kit\/dialog\/Dialog\.example\.tsx imports \.\/Dialog; import the kit only from "\.\.\/index"/);
    has(bad, /^catalog: kit\/dialog\/Dialog\.example\.tsx does not use Dialog\.Title, a required part$/);
    const noIcon = exampleProblems(real, REPO, (f) => fs.readFileSync(path.join(REPO, f), 'utf8').replace(/<IconButton[\s\S]*?<\/IconButton>/, ''));
    has(noIcon, /Button\.example\.tsx does not use IconButton; the golden example uses every component in its folder$/);
  },

  '[golden-example-valid] example: no default export, or a missing file, fails'() {
    const bad = exampleProblems(real, REPO, (f) => (f.endsWith('Field.example.tsx') ? fs.readFileSync(path.join(REPO, f), 'utf8').replace('export default function', 'export function') : f.endsWith('Dialog.example.tsx') ? null : fs.readFileSync(path.join(REPO, f), 'utf8')));
    has(bad, /^catalog: kit\/field\/Field\.example\.tsx must default-export a component/);
    has(bad, /^catalog: kit\/dialog\/Dialog\.example\.tsx does not exist/);
  },

  '[catalog-matches-kit] prose: a long description, too many items, an unknown instead and an em dash fail'() {
    const bad = proseProblems(seeded((f) => {
      const b = f.button.components.Button;
      b.description = `${'A very long description. '.repeat(3)}And more`;
      b.a11y = ['one', 'two', 'three', 'four', 'five'];
      b.avoidWhen[0].instead = 'Hyperlink';
      b.useWhen[0] = `Saving ${EM} or sending.`;
    }));
    has(bad, /Button\.description must be one sentence ending in a full stop$/);
    has(bad, /Button\.a11y has 5 items; the limit is 4$/);
    has(bad, /Button\.avoidWhen\[0\]\.instead names Hyperlink, which is neither a catalog entry nor a native element$/);
    has(bad, /^catalog: kit\/button\/button\.catalog\.json:\d+ em-dash em dash/);
  },

  '[catalog-matches-kit] aggregate: a committed kit/catalog.json that differs from the build fails'() {
    const root = seededTree('aggregate');
    const file = path.join(root, AGGREGATE);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"version": 1', '"version": 2'));
    has(aggregateProblems(loadCatalog(root), root), /^catalog: kit\/catalog\.json differs from what the folder catalogs and examples build/);
    fs.writeFileSync(path.join(root, 'kit/button/Button.example.tsx'), '// edited\n' + fs.readFileSync(path.join(REPO, 'kit/button/Button.example.tsx'), 'utf8'));
    fs.copyFileSync(path.join(REPO, AGGREGATE), file);
    has(aggregateProblems(loadCatalog(root), root), /differs from what the folder catalogs and examples build/);
  },

  '[catalog-matches-kit] props: a literal union listed with no enum, a wrong required list, a wrong anyOf and a passthrough that lacks a forwarded prop each fail'() {
    const bad = propsProblems(kit, seeded((f) => {
      delete f.button.components.Button.props.properties.variant.enum;
      f.tabs.components.Tabs.parts.Tab.props.required = [];
      f.button.components.IconButton.props.anyOf[0].required = ['icon'];
    }));
    has(bad, /Button\.props\.variant has no enum, but the type is the literal union \w+(?:, \w+)+$/);
    has(bad, /Tabs\.parts\.Tab\.props\.required is \(none\), but the type requires value$/);
    has(bad, /IconButton\.props\.anyOf is \{icon\} or .*, but the type requires /);
    const over = propsProblems(kit, seeded((f) => { f.button.components.Button.props.required = ['size']; }));
    has(over, /Button\.props\.required is size, but the type requires \(none\)$/);
    const c = seeded((f) => { f.button.components.Button.passthrough = 'react#AriaAttributes'; });
    has(propsProblems(readKit(c), c), /Button: .* reach the component but are not on its passthrough react#AriaAttributes$/);
  },

  '[catalog-matches-kit] defaults: a default the component does not set, and a defaulted prop left out, each fail'() {
    const bad = defaultsProblems(kit, seeded((f) => {
      f.button.components.Button.props.properties.disabled.default = false;
      delete f.button.components.Button.props.properties.size;
    }));
    has(bad, /Button\.props\.disabled\.default is false, but the component sets no default for disabled$/);
    has(bad, /Button: the component defaults size, which is not listed$/);
  },

  '[catalog-matches-kit] parts: a required part that does not exist, and a compound entry with none, fail'() {
    const bad = partsProblems(kit, seeded((f) => {
      f.dialog.components.Dialog.requiredParts = ['Root', 'Hat'];
      f.tabs.components.Tabs.requiredParts = [];
    }));
    has(bad, /Dialog\.requiredParts names Hat, which is not a part of Dialog$/);
    has(bad, /Tabs is compound, so it needs requiredParts$/);
  },

  '[golden-example-valid] example: a second example in a folder, and one that does not parse, fail'() {
    const root = seededTree('stray');
    fs.copyFileSync(path.join(root, 'kit/button/Button.example.tsx'), path.join(root, 'kit/button/Second.example.tsx'));
    fs.writeFileSync(path.join(root, 'kit/field/Field.example.tsx'), 'export default function Broken( {');
    const bad = exampleProblems(real, root);
    has(bad, /^catalog: kit\/button\/Second\.example\.tsx is an example .* does not name; each folder has one golden example$/);
    has(bad, /^catalog: kit\/field\/Field\.example\.tsx could not be parsed$/);
  },

  '[golden-example-valid] example: a whole page passes only when its folder names it, and it is held to the same rules'() {
    const root = seededTree('pages');
    const page = path.join(root, 'kit/button/Actions.example.tsx');
    const named = seeded((f) => { f.button.pages = ['Actions.example.tsx']; });
    fs.copyFileSync(path.join(root, 'kit/field/Field.example.tsx'), page);
    has(exampleProblems(real, root), /Actions\.example\.tsx is an example .* does not name/);
    assert.deepEqual(exampleProblems(named, root), []);
    fs.writeFileSync(page, 'import { Button } from "./Button";\nexport default function Page() { return <Button>Save</Button>; }\n');
    has(exampleProblems(named, root), /Actions\.example\.tsx imports \.\/Button; import the kit only from/);
    fs.rmSync(page);
    has(exampleProblems(named, root), /Actions\.example\.tsx does not exist/);
    has(schemaProblems(seeded((f) => { f.button.pages = 'Actions.example.tsx'; })), /button\.catalog\.json: pages must list whole-page examples/);
  },

  '[catalog-matches-kit] prose and schema: text past its limit and a prop with no description fail; at the limit it passes'() {
    const long = (n) => `${'A'.repeat(n - 1)}.`;
    const at = (n, i) => proseProblems(seeded((f) => { const b = f.button.components.Button; b.description = long(n); b.props.properties.size.description = long(n); b.a11y = [long(i)]; }));
    assert.deepEqual(at(140, 120), []);
    const bad = at(141, 121);
    has(bad, /Button\.description is 141 characters; the limit is 140$/);
    has(bad, /Button\.props\.size\.description is 141 characters; the limit is 140$/);
    has(bad, /Button\.a11y\[0\] is 121 characters; the limit is 120$/);
    has(schemaProblems(seeded((f) => { delete f.button.components.Button.props.properties.size.description; })), /Button\.props\.properties\.size has no description$/);
  },

  '[catalog-matches-kit] props: every way a listed prop can disagree with its type fails, each on its own'() {
    const base = propsProblems(kit, real).length;
    assert.equal(base, 0);
    const P = (f, folder, comp, part) => { const c = f[folder].components[comp]; return (part ? c.parts[part] : c).props.properties; };
    for (const [change, says] of [
      [(f) => { P(f, 'button', 'IconButton')['aria-label'].enum = ['Undo']; }, /IconButton\.props\.aria-label has an enum, but the type string.* is not a literal union$/],
      [(f) => { P(f, 'button', 'Button').loading.type = 'number'; }, /Button\.props\.loading type is number, but/],
      [(f) => { P(f, 'button', 'Button').variant.enum.push('seeded'); }, /Button\.props\.variant enum is .*, seeded, but the type allows \w+(?:, \w+)+$/],
      [(f) => { P(f, 'figure', 'Figure').value.anyOf = [{ type: 'number' }, { type: 'boolean' }]; }, /Figure\.props\.value anyOf types are number, boolean, but the type .* holds /],
      [(f) => { P(f, 'figure', 'Figure').value.anyOf = [{ type: 'number' }, { type: 'string', enum: ['a'] }]; }, /Figure\.props\.value anyOf string branch has an enum, but/],
      [(f) => { const p = P(f, 'button', 'Button'); p.size = { 'x-type': 'node', description: 'A size.' }; }, /Button\.props\.size x-type is node, but the type .* is plain JSON; use "type": "string"$/],
      [(f) => { const p = P(f, 'figure', 'Figure'); p.value = { 'x-type': 'object', description: 'A value.' }; }, /Figure\.props\.value x-type is object, but the type .* is plain JSON; use "anyOf": /],
      [(f) => { P(f, 'button', 'IconButton').children['x-type'] = 'function'; }, /IconButton\.props\.children x-type is function, but the type .* holds no function$/],
      [(f) => { P(f, 'dialog', 'Dialog', 'Root').onOpenChange['x-type'] = 'node'; }, /Dialog\.parts\.Root\.props\.onOpenChange x-type is node, but the type .* holds no node$/],
      [(f) => { P(f, 'button', 'Button').variant['x-from'] = 'ui-sdk'; }, /Button\.props\.variant is declared under kit\/, so it is kit-owned and takes no x-from$/],
      [(f) => { delete f.button.components.Button.passthrough; }, /Button forwards props it does not own \(.*\), so it needs a passthrough type$/],
      [(f) => { f.dialog.components.Dialog.parts.CloseIcon.passthrough = 'react#AriaAttributes'; }, /Dialog\.parts\.CloseIcon has passthrough react#AriaAttributes, but every prop it takes is kit-owned$/],
      [(f) => { f.button.components.Button.props.anyOf = [{ required: ['size'] }, { required: ['variant'] }]; }, /Button\.props\.anyOf is stated, but the props type is not a union of different required props$/],
      [(f) => { delete f.button.components.IconButton.extends; }, /IconButton: kit-owned prop \w+ \(declared under kit\/\) is not listed$/],
    ]) has(propsProblems(kit, seeded(change)), says);
    const c = seeded((f) => { f.dialog.components.Dialog.parts.Root.passthrough = 'react#AriaAttributes'; });
    has(propsProblems(readKit(c), c), /Dialog\.parts\.Root\.props\.open has x-from, but the passthrough react#AriaAttributes has no open$/);
  },

  '[catalog-matches-kit] coverage, parts and defaults: a file with another name, two entries for one export, parts on a component, none on a compound and a default nobody can state each fail'() {
    const twice = seeded((f) => { f.field.components.Button = structuredClone(f.button.components.Button); });
    has(coverageProblems(kit, twice), /Button has an entry in both kit\/button\/button\.catalog\.json and kit\/field\/field\.catalog\.json; it needs exactly one$/);
    const renamed = structuredClone(real);
    renamed.find((c) => c.folder === 'button').file = 'kit/button/btn.catalog.json';
    has(coverageProblems(kit, renamed), /^catalog: kit\/button\/btn\.catalog\.json should be named kit\/button\/button\.catalog\.json$/);
    has(partsProblems(kit, seeded((f) => { f.button.components.Button.parts = {}; })), /Button has parts, but Button is a component, not a compound object$/);
    has(partsProblems(kit, seeded((f) => { delete f.dialog.components.Dialog.parts; })), /Dialog: Dialog is compound \(.*Root.*\); list its parts$/);
    has(partsProblems(kit, seeded((f) => { f.dialog.components.Dialog.parts.Close.inside = 'Hat'; })), /Dialog\.parts\.Close\.inside names Hat, which is not a part of Dialog$/);
    // A default that is an expression, on the component itself and on the one it extends.
    const [initial] = /\bsize = "\w+"/.exec(fs.readFileSync(path.join(REPO, 'kit/button/Button.tsx'), 'utf8'));
    const root = seededTree('computed', 'kit/button/Button.tsx', initial, 'size = pickSize()');
    const c = loadCatalog(root), bad = defaultsProblems(readKit(c, root), c);
    for (const name of ['Button', 'IconButton']) has(bad, new RegExp(` ${name}\\.props\\.size: the initializer pickSize\\(\\) is not a literal the catalog can state$`));
    const kinds = defaultsProblems(kit, seeded((f) => { f.button.components.Button.props.properties.loading.default = true; delete f.textarea.components.Textarea.props.properties.rows.default; }));
    has(kinds, /Button\.props\.loading\.default is true, but the component defaults it to false$/);
    has(kinds, /Textarea\.props\.rows: the component defaults it to \d+; state "default": \d+$/);
  },

  'schema: every shape an entry, a prop and a file may not have fails, naming it'() {
    const button = (f) => f.button.components.Button, size = (f) => button(f).props.properties.size;
    for (const [change, says] of [
      [(f) => { f.button.version = 1; }, /button\.catalog\.json has unknown key version$/],
      [(f) => { delete f.button.example; }, /example must name a <File>\.example\.tsx in kit\/button\/$/],
      [(f) => { f.button.example = 'Button.tsx'; }, /example must name a <File>\.example\.tsx in kit\/button\/$/],
      [(f) => { f.button.components = {}; }, /components must name at least one component$/],
      [(f) => { f.button.components.Button = 'a button'; }, / Button is not an object$/],
      [(f) => { delete button(f).description; }, / Button has no description$/],
      [(f) => { delete button(f).props; }, / Button has neither props nor parts$/],
      [(f) => { f.dialog.components.Dialog.props = structuredClone(button(f).props); }, / Dialog is compound \(it has parts\), so props belong on its parts, not the top level$/],
      [(f) => { f.dialog.components.Dialog.parts = []; }, / Dialog\.parts must be an object$/],
      [(f) => { delete f.dialog.components.Dialog.parts.Title.props; }, / Dialog\.parts\.Title has no props$/],
      [(f) => { f.dialog.components.Dialog.parts.Title.requiredParts = []; }, / Dialog\.parts\.Title has unknown key requiredParts$/],
      [(f) => { button(f).inside = 'Root'; }, / Button has unknown key inside$/],
      [(f) => { f.dialog.components.Dialog.parts.Title.inside = 7; }, / Dialog\.parts\.Title\.inside must be a part name or a list of them$/],
      [(f) => { f.button.components.IconButton.extends = ['Button']; }, / IconButton\.extends must be a string$/],
      [(f) => { button(f).passthrough = 7; }, / Button\.passthrough must be a string$/],
      [(f) => { button(f).passthrough = '@ui-sdk/react/button'; }, / Button\.passthrough must be <module>#<type or component>/],
      [(f) => { button(f).className = true; }, / Button\.className may only be false/],
      [(f) => { button(f).slots = 'default'; }, / Button\.slots must be a list of strings$/],
      [(f) => { f.dialog.components.Dialog.requiredParts = [1]; }, / Dialog\.requiredParts must be a list of strings$/],
      [(f) => { button(f).useWhen = 'Always.'; }, / Button\.useWhen must be a list of strings or \{ text, instead \}$/],
      [(f) => { button(f).avoidWhen = [{ text: 'Links.' }]; }, / Button\.avoidWhen must be a list of strings or \{ text, instead \}$/],
      [(f) => { button(f).avoidWhen = [{ text: 'Links.', instead: 'a', why: 'x' }]; }, / Button\.avoidWhen must be a list of strings or \{ text, instead \}$/],
      [(f) => { button(f).a11y = [{ text: 'a', instead: 'b' }]; }, / Button\.a11y must be a list of strings$/],
      [(f) => { button(f).props = []; }, / Button\.props must be \{ "type": "object", "properties": \{\}, "required": \[\] \}$/],
      [(f) => { delete button(f).props.required; }, / Button\.props must be \{ "type": "object"/],
      [(f) => { button(f).props.additionalProperties = false; }, / Button\.props has unknown key additionalProperties$/],
      [(f) => { button(f).props.required = ['hat']; }, / Button\.props: required hat is not in properties$/],
      [(f) => { button(f).props.anyOf = [{ required: ['size'] }]; }, / Button\.props\.anyOf must be two or more/],
      [(f) => { button(f).props.anyOf = [{ required: ['size'] }, { required: ['hat'] }]; }, / Button\.props: required hat is not in properties$/],
      [(f) => { button(f).props.properties.className = { type: 'string', description: 'x' }; }, /className is accepted everywhere and is never listed$/],
      [(f) => { button(f).props.properties.size = 'm'; }, /properties\.size is not an object$/],
      [(f) => { size(f).type = 'object'; }, /size\.type "object" is not one of string, boolean, number$/],
      [(f) => { delete size(f).type; }, /size has key enum, which a "x-type" prop does not take$/],
      [(f) => { size(f).values = []; }, /size has key values, which a "type" prop does not take$/],
      [(f) => { button(f).props.properties.size = { anyOf: [{ type: 'string' }], description: 'x' }; }, /size\.anyOf must be two or more/],
      [(f) => { button(f).props.properties.size = { anyOf: [{ type: 'string' }, { type: 'string' }], description: 'x' }; }, /size\.anyOf must be two or more/],
      [(f) => { button(f).props.properties.size = { 'x-type': 'date', description: 'x' }; }, /size needs "type" \(.*\), "anyOf" or "x-type" \(node, element, function, object\)$/],
      [(f) => { size(f).enum = []; }, /size\.enum must be a list of string values$/],
      [(f) => { size(f).enum = ['s', 1]; }, /size\.enum must be a list of string values$/],
      [(f) => { size(f).default = 1; }, /size\.default must be a string$/],
      [(f) => { size(f).default = 'seeded'; }, /size\.default "seeded" is not in its enum$/],
      [(f) => { size(f).description = ' '; }, /size has no description$/],
    ]) has(schemaProblems(seeded(change)), says);
    // Every name a browser follows or fetches has to carry the address marker.
    for (const name of ['href', 'src', 'srcSet', 'action', 'formAction', 'poster', 'url', 'cite']) has(schemaProblems(seeded((f) => { button(f).props.properties[name] = { type: 'string', description: 'x' }; })), new RegExp(`${name} is named like an address`));
    const root = seededTree('not-json');
    fs.writeFileSync(path.join(root, 'kit/button/button.catalog.json'), '{');
    fs.writeFileSync(path.join(root, 'kit/field/field.catalog.json'), '[]');
    const bad = catalogProblems(root);
    has(bad, /^catalog: kit\/button\/button\.catalog\.json is not valid JSON: /);
    has(bad, /^catalog: kit\/field\/field\.catalog\.json must be \{ "example"/);
  },

  '[golden-example-valid] example: what is exported has to be a component, and the kit comes only from its index'() {
    const file = 'kit/button/Button.example.tsx', now = fs.readFileSync(path.join(REPO, file), 'utf8');
    const at = (text) => exampleProblems(real, REPO, (f) => (f === file ? text : fs.readFileSync(path.join(REPO, f), 'utf8')));
    assert.deepEqual(at(now), []);
    const name = /export default function (\w+)/.exec(now)[1];
    assert.deepEqual(at(`${now.replace('export default function', 'function')}\nexport default ${name};\n`), []);
    for (const text of [now.replace(name, name.toLowerCase()), `${now.replace('export default function', 'function')}\nexport default "Page";\n`, `${now.replace('export default function', 'function')}\nexport default Missing;\n`]) has(at(text), /Button\.example\.tsx must default-export a component/);
    for (const spec of ['./Button', '../button/Button', '../dialog', '../index.ts']) has(at(`import x from "${spec}";\n${now}`), /Button\.example\.tsx imports .*; import the kit only from "\.\.\/index"/);
    assert.deepEqual(at(`import x from "react";\n${now}`), []);
    // A component named only in a comment, a string or an import is not used.
    has(at(`${now.replace(/(<\/?)IconButton\b/g, '$1b')}\n// <IconButton />\nconst s = "<IconButton />";\n`), /does not use IconButton/);
  },

  '[catalog-matches-kit] prose: every entry, part and list is read, and an instead is an entry, a part or a native element'() {
    const button = (f) => f.button.components.Button, title = (f) => f.dialog.components.Dialog.parts.Title;
    for (const [change, says] of [
      [(f) => { button(f).description = 'Two. Sentences.'; }, /Button\.description must be one sentence/],
      [(f) => { button(f).description = 'No stop'; }, /Button\.description must be one sentence/],
      [(f) => { title(f).description = 'No stop'; }, /Dialog\.parts\.Title\.description must be one sentence/],
      [(f) => { for (const k of ['useWhen', 'avoidWhen', 'a11y']) button(f)[k] = ['a', 'b', 'c', 'd', 'e']; }, /Button\.avoidWhen has 5 items; the limit is 4$/],
      [(f) => { button(f).useWhen = ['a', 'b', 'c', 'd', 'e']; }, /Button\.useWhen has 5 items; the limit is 4$/],
      [(f) => { button(f).useWhen = [' ']; }, /Button\.useWhen\[0\] is empty$/],
      [(f) => { button(f).avoidWhen = [{ text: `${'a'.repeat(121)}`, instead: 'a' }]; }, /Button\.avoidWhen\[0\] is 121 characters; the limit is 120$/],
      [(f) => { button(f).avoidWhen = [{ text: 'A dialog.', instead: 'Dialog.Hat' }]; }, /instead names Dialog\.Hat, which is neither/],
      [(f) => { button(f).avoidWhen = [{ text: 'A dialog.', instead: 'Hat.Title' }]; }, /instead names Hat\.Title, which is neither/],
    ]) has(proseProblems(seeded(change)), says);
    assert.deepEqual(proseProblems(seeded((f) => { button(f).avoidWhen = ['a', { text: 'b', instead: 'Dialog' }, { text: 'c', instead: 'Dialog.Title' }, { text: 'd', instead: 'textarea' }]; button(f).description = 'One, e.g. this one.'; })), []);
  },

  'catalogProblems: the whole check reports a fault of every kind at once, and a schema fault stops it there'() {
    const all = catalogProblems(REPO, seeded((f) => {
      delete f.button.components.IconButton;
      f.button.components.Button.props.properties.variant.enum = [f.button.components.Button.props.properties.variant.default];
      const size = f.button.components.Button.props.properties.size;
      size.default = size.enum.find((v) => v !== size.default);
      f.button.components.Button.a11y = ['one', 'two', 'three', 'four', 'five'];
      f.dialog.components.Dialog.requiredParts = ['Hat'];
      f.field.example = 'Gone.example.tsx';
    }));
    for (const re of [/which has no catalog entry$/, /Button\.props\.variant enum is \w+, but the type allows \w+,/, /Button\.props\.size\.default is "/, /requiredParts names Hat/, /Gone\.example\.tsx does not exist/, /Button\.a11y has 5 items/, /kit\/catalog\.json/]) has(all, re);
    const schema = catalogProblems(REPO, seeded((f) => { f.button.components.Button.variants = []; f.button.components.Button.a11y = ['one', 'two', 'three', 'four', 'five']; }));
    assert.deepEqual(schema, ['catalog: kit/button/button.catalog.json Button has unknown key variants']);
  },

  'catalog:check: the command exits 0 on a clean tree, and 1 with the reason when the built catalog is gone'() {
    const root = seededTree('command');
    fs.symlinkSync(path.join(REPO, 'tokens'), path.join(root, 'tokens'), 'dir');
    const run = () => spawnSync(process.execPath, [path.join(root, 'kit/catalog/check.mjs')], { encoding: 'utf8' });
    const clean = run();
    assert.equal(clean.status, 0, clean.stderr);
    fs.rmSync(path.join(root, AGGREGATE));
    const gone = run();
    assert.equal(gone.status, 1);
    assert.equal(gone.stdout, '');
    assert.match(gone.stderr, /^catalog: kit\/catalog\.json is missing; run npm run catalog:build and commit it$/m);
  },

  '[catalog-matches-kit] coverage: a component folder with no catalog file fails'() {
    const root = seededTree('folder');
    // A folder name no real component uses (kit/tabs was used here until Tabs became a real component).
    fs.mkdirSync(path.join(root, 'kit/seeded'));
    fs.writeFileSync(path.join(root, 'kit/seeded/Seeded.tsx'), 'export function Seeded() { return null; }\n');
    has(coverageProblems(readKit(loadCatalog(root), root), loadCatalog(root), root), /^catalog: kit\/seeded\/ holds a component but no seeded\.catalog\.json$/);
  },
};

let failed = 0;
try {
  for (const [name, fn] of Object.entries(tests)) {
    try {
      fn();
      console.log(`ok    ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL  ${name}\n      ${String(e.message).split('\n').join('\n      ')}`);
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`kit/catalog/test.mjs: ${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
