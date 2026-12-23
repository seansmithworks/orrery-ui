// The signature layer: tokens/brands/<name>/signature.json, read against tokens/checks/signature.schema.json.
// A brand is recognisable by owned moves repeated across screens; tokens only reach shape, type and colour, so the moves
// and the composition live here. The build calls signatureGate for every brand folder: a generated brand must have a
// signature.json, and any brand that has one must pass the schema, name a real reference signature, and use no banned move.
// Every function returns failure lines; none writes.
import fs from 'node:fs';
import path from 'node:path';
import { TOKENS } from './source.mjs';

const CHECKS = path.join(TOKENS, 'checks');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
export const SIGNATURE_FILE = 'signature.json';
// What `npm run brand:new` writes where the builder must write a move or pick a reference signature. The build fails on any left.
export const PLACEHOLDER_TEXT = 'REPLACE:';
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

/**
 * The subset of JSON Schema 2020-12 the signature schema uses: type, enum, required, properties, additionalProperties: false,
 * items, minItems, maxItems, minLength, maxLength and local $ref. Returns one line per problem, each naming its path.
 */
export function validate(schema, value, root = schema, at = '') {
  if (schema.$ref) return validate(schema.$ref.replace(/^#\//, '').split('/').reduce((n, k) => n[k], root), value, root, at);
  const where = at || 'the file';
  const bad = [];
  const type = schema.type ?? (schema.properties ? 'object' : undefined);
  const is = { object: isObj(value), array: Array.isArray(value), string: typeof value === 'string' };
  if (type && !is[type]) return [`${where} must be ${type === 'array' ? 'a list' : type === 'object' ? 'an object' : 'a string'}`];
  if (schema.enum && !schema.enum.includes(value)) return [`${where} is ${JSON.stringify(value)}; use one of ${schema.enum.join(', ')}`];
  if (type === 'string') {
    if (schema.minLength !== undefined && !value.trim()) bad.push(`${where} is empty`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) bad.push(`${where} is ${value.length} characters; keep it to ${schema.maxLength}`);
  }
  if (type === 'array') {
    if (schema.minItems !== undefined && value.length < schema.minItems) bad.push(`${where} has ${value.length}; it needs ${schema.minItems} to ${schema.maxItems ?? 'any number'}`);
    else if (schema.maxItems !== undefined && value.length > schema.maxItems) bad.push(`${where} has ${value.length}; it needs ${schema.minItems ?? 0} to ${schema.maxItems}`);
    if (schema.items) value.forEach((v, i) => bad.push(...validate(schema.items, v, root, `${at}[${i}]`)));
  }
  if (type === 'object') {
    const key = (k) => (at ? `${at}.${k}` : k);
    for (const k of schema.required ?? []) if (value[k] === undefined) bad.push(`${key(k)} is missing`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties?.[k]) bad.push(...validate(schema.properties[k], v, root, key(k)));
      else if (schema.additionalProperties === false) bad.push(`${key(k)} is not a field of the signature schema`);
    }
  }
  return bad;
}

/** Banned-pattern hits in one move's text fields: [{ field, id, why, match }]. */
export function bannedHits(move, lint) {
  const hits = [];
  for (const field of lint.fields) {
    const text = typeof move?.[field] === 'string' ? move[field] : '';
    for (const b of lint.banned) {
      const m = new RegExp(b.pattern, 'i').exec(text);
      if (m && !(b.unless && new RegExp(b.unless, 'i').test(text))) hits.push({ field, id: b.id, why: b.why, match: m[0] });
    }
  }
  return hits;
}

/** True when text holds more than one sentence: a ., ! or ? followed by a space and more text (2.5px and e.g. do not count). */
export const sentences = (text) => String(text).trim().split(/(?<!\be\.g)(?<!\bi\.e)[.!?]\s+(?=\S)/).length;

/** Every string in a document that is still a scaffold placeholder, by path. */
function placeholders(value, at = '') {
  if (typeof value === 'string') return value.startsWith(PLACEHOLDER_TEXT) ? [at] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => placeholders(v, `${at}[${i}]`));
  if (isObj(value)) return Object.entries(value).flatMap(([k, v]) => placeholders(v, at ? `${at}.${k}` : k));
  return [];
}

/**
 * Problems with one signature document. `references` is tokens/checks/references.json. Placeholders are reported alone,
 * since a half-filled scaffold would otherwise also fail every check its placeholders stand in for.
 */
export function signatureProblems(doc, brand, { schema = readJson(path.join(CHECKS, 'signature.schema.json')), references = readJson(path.join(CHECKS, 'references.json')) } = {}) {
  const at = `signature: brand ${brand}: ${SIGNATURE_FILE}`;
  const left = placeholders(doc);
  if (left.length) return left.map((p) => `placeholder: brand ${brand}: ${SIGNATURE_FILE} ${p} is still the scaffold placeholder; write it from seed.md and docs/plans/lineup/brand-brief.md (Signature)`);
  const shape = validate(schema, doc);
  if (shape.length) return shape.map((line) => `${at} ${line}`);
  const bad = [];
  const ref = references.references.find((r) => r.id === doc.origin.reference);
  if (!ref) bad.push(`${at} origin.reference ${JSON.stringify(doc.origin.reference)} is not a reference id in tokens/checks/references.json`);
  else if (!ref.signature.includes(doc.origin.signature)) bad.push(`${at} origin.signature is not one of reference ${ref.id}'s signatures (${ref.signature.map((s) => JSON.stringify(s)).join('; ')})`);
  if (!references.data[doc.composition.numbers]) bad.push(`${at} composition.numbers is ${JSON.stringify(doc.composition.numbers)}; use a key of data in tokens/checks/references.json (${Object.keys(references.data).join(', ')})`);
  const lint = schema['x-orrery-lint'];
  doc.moves.forEach((m, i) => {
    for (const h of bannedHits(m, lint)) bad.push(`${at} moves[${i}].${h.field} names a banned move (${h.id}: "${h.match}"): ${h.why}`);
    for (const f of lint.oneSentence) if (sentences(m[f]) > 1) bad.push(`${at} moves[${i}].${f} is more than one sentence; say what the move is in one`);
  });
  const names = doc.moves.map((m) => m.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) bad.push(`${at} two moves share a name`);
  return bad;
}

/** The grid character a brand folder's signature.json names, or undefined: with no file, or one signatureGate already fails. */
export function gridCharacter(dir) {
  const file = path.join(dir, SIGNATURE_FILE);
  try { return fs.existsSync(file) ? readJson(file).composition?.grid : undefined; } catch { return undefined; }
}

/**
 * The build gate for one brand folder. A folder marked generated must have a signature.json; any folder that has one is
 * checked by signatureProblems. A hand-made brand without one passes.
 */
export function signatureGate(dir, brand, generated, opts) {
  const file = path.join(dir, SIGNATURE_FILE);
  if (!fs.existsSync(file)) return generated === true ? [`signature: brand ${brand} is marked generated but has no ${SIGNATURE_FILE}; npm run brand:new writes one, or copy tokens/checks/signature.example.json and fill it (docs/plans/lineup/brand-brief.md, Signature)`] : [];
  let doc;
  try { doc = readJson(file); } catch (e) { return [`signature: brand ${brand}: ${SIGNATURE_FILE} is not valid JSON: ${e.message.split('\n')[0]}`]; }
  return signatureProblems(doc, brand, opts);
}
