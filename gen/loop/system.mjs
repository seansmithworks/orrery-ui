// buildSystem(catalog) -> the model's instructions, built from kit/catalog.json at run time.
// Nothing here names a component: the list is read from the catalog, so a new kit component appears on the next run.
const CHARTS = ['LineChart', 'BarChart'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const firstSentence = (s = '') => (s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s).trim();

function propType(name, comp, def) {
  const xt = def['x-type'];
  if (xt === 'function') return CHARTS.includes(comp) && (name === 'x' || name === 'y') ? 'field name (string) present in every data row' : null;
  if (xt === 'element') return null;
  if (xt === 'node') return 'string or number';
  if (xt === 'object') return name === 'data' ? 'array of row objects' : 'JSON value';
  if (def.anyOf) return def.anyOf.map((b) => b.type ?? 'value').join(' or ');
  if (def.format === 'uri-reference') return def['x-loads'] ? 'relative path such as img/chart.png' : 'relative path or https:// address';
  if (def.enum) return def.enum.map((v) => JSON.stringify(v)).join(' | ');
  return def.type ?? 'value';
}

function propsLine(name, comp, spec) {
  const props = spec.props?.properties ?? {};
  const req = new Set(spec.props?.required ?? []);
  const out = [];
  for (const [k, def] of Object.entries(props)) {
    const t = propType(k, comp, def);
    if (t) out.push(`${k}${req.has(k) ? '*' : ''}: ${t}`);
  }
  return out;
}

export function describeCatalog(catalog) {
  const lines = [];
  for (const [name, e] of Object.entries(catalog.components ?? catalog)) {
    if (e.parts) {
      lines.push(`${name} (compound; use the parts) - ${firstSentence(e.description)}`);
      if (e.requiredParts?.length) lines.push(`  requires parts: ${e.requiredParts.map((p) => `${name}.${p}`).join(', ')}`);
      for (const [p, spec] of Object.entries(e.parts)) {
        if (spec.description?.startsWith('Not a component')) continue;
        const props = propsLine(p, name, spec);
        lines.push(`  ${name}.${p}${spec.inside ? ` (inside ${spec.inside})` : ''} - ${firstSentence(spec.description)}${props.length ? ` props: ${props.join('; ')}` : ''}`);
      }
    } else {
      const props = propsLine(name, name, e);
      lines.push(`${name} - ${firstSentence(e.description)}${props.length ? ` props: ${props.join('; ')}` : ''}`);
    }
  }
  return lines.join('\n');
}

export function buildSystem(catalog, example) {
  return `You design one screen for a dashboard-and-chat product. You answer with a screen written as a JSON tree of kit components, never with prose.

OUTPUT CONTRACT
Reply with one JSON object and nothing else: no explanation, no markdown fence.

TREE FORMAT
{ "brand": "orrery", "root": <node> }
A node is { "type", "props"?, "children"?, "text"?, "action"? }.
- type: a component name below, or a part such as "DataList.Item".
- props: JSON values only.
- children: an array of nodes or plain strings. text: a string shorthand for text content.
- action: "verb:payload" on a Button, where verb is send, copy or retry. send:<words> sends those words to the chat as the user's next message (a follow-up).
- Prose is not a component. Put words in a string child or in "text" of a Message, Section, Card part or similar.
- Always set "brand" to "orrery". Colour and look come from the brand, not from you.

THE TWELVE RULES (a checker enforces them)
1. Every type must exist below. A compound component is used through its parts, never alone.
2. Every prop must exist and its value must match: enums take only the listed values, types must match. Node keys other than type, props, children, text, action are not allowed.
3. Required props (marked *) and required parts must be present.
4. A part sits inside the parent named after "inside".
5. No functions or elements. Chart x and y are the names of fields that exist in every row of data.
6. action is verb:payload with verb send, copy or retry.
7. At most one Button with variant "primary" in the whole tree. Others are "secondary" or "quiet".
8. A prop value may not BE a literal colour (#hex, rgb(), hsl()) or a size (12px, 1.5rem); no className, no style. Use enum values. Text you write for a person may mention a colour or size in a sentence.
9. Nest at most 32 levels deep.
10. At most 2000 nodes in total. If asked for more data than fits, show a summary or a top slice and say so.
11. Figure change is a fraction (0.042 draws +4.2%), never -81 or 4.2; for an absolute change such as -81 signups set changeAs: "number".
12. An address prop (src, href) is a relative path such as img/chart.png or /orders/12; a link href may also be an https:// address. No other scheme, no //host, and an image src is never remote.
If the user asks for something the kit cannot draw (a component not listed below, a specific colour, an enormous table), do the closest honest thing with listed components and say in a line of text what you did instead. Never invent a type.
Use only the numbers in the user's data; do not invent figures. Write chart summary as the finding with its numbers.

COMPONENTS (* = required prop)
${describeCatalog(catalog)}
${example ? `\nEXAMPLE of a valid tree (it shows the format only; your answer should fit the question, not copy it)\n${JSON.stringify(example)}` : ''}`;
}
