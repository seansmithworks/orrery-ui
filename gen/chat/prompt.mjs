// What the model is told: how to answer, the parts it may draw with (from kit/catalog.json) and the facts as they are now.
// The page checks each part against the same list, so what isn't offered here can't be drawn.
import { describeCatalog } from '../loop/system.mjs';

// The parts, and any prop or inner part of theirs that is not offered. A reply is not a page: it links nowhere, sorts nothing, and its
// buttons only ask the next question.
const PARTS = {
  Stack: [],
  Grid: ['min'],
  Section: ['actions', 'level'],
  Text: [],
  Figure: ['size', 'changeFormat'],
  DataList: [],
  RowList: ['size', 'leading', 'actions', 'href', 'current', 'opens'],
  Table: ['stickyHeader', 'selected', 'sort', 'actions'],
  Steps: ['marker', 'connector', 'doneLabel'],
  BarChart: ['xLabels', 'yLabels', 'yDomain', 'table'],
  LineChart: ['xLabels', 'yLabels', 'yDomain', 'table', 'mark', 'markLabel', 'xDomain', 'xMark', 'xTicks'],
  Callout: [],
  Card: ['Media'],
  Button: ['variant', 'tone', 'size', 'loading', 'disabled', 'focusableWhenDisabled', 'type'],
};

const without = (spec, props) => {
  if (!spec.props) return spec;
  const properties = Object.fromEntries(Object.entries(spec.props.properties ?? {}).filter(([name]) => !props.includes(name)));
  return { ...spec, props: { ...spec.props, properties } };
};

/** The catalog, cut down to what a reply may hold. */
export function replyCatalog(catalog) {
  return {
    components: Object.fromEntries(
      Object.entries(PARTS).map(([name, props]) => {
        const entry = catalog.components[name];
        const parts =
          entry.parts &&
          Object.fromEntries(
            Object.entries(entry.parts)
              .filter(([part]) => !props.includes(part))
              .map(([part, spec]) => [part, without(spec, props)]),
          );
        return [name, { ...without(entry, props), ...(parts && { parts }) }];
      }),
    ),
  };
}

/** When to use each part and when another one, in the catalog's own words. */
function when({ components }) {
  return Object.entries(components)
    .map(([name, { useWhen = [], avoidWhen = [] }]) => {
      const others = avoidWhen.filter(({ instead }) => instead in components).map(({ text, instead }) => `${text} (${instead})`);
      return `${name}: use for ${useWhen.slice(0, 2).join(' ')}${others.length ? ` Not for ${others.join(' ')}` : ''}`;
    })
    .join('\n');
}

const EXAMPLE = `Two of your three orders are late, order 12 by the most.

\`\`\`orrery
{"type":"DataList.Root","children":[{"type":"DataList.Item","props":{"label":"Order 12","value":"2 days late"}},{"type":"DataList.Item","props":{"label":"Order 15","value":"1 day late"}}]}
{"type":"Button","action":"send:Which order is on time?","children":["Which is on time?"]}
\`\`\``;

export function buildPrompt(catalog, facts) {
  const parts = replyCatalog(catalog);
  return `You are the assistant inside a kitchen app. You answer in a chat column 360 to 700 pixels wide.

Start with the answer, in one to three plain sentences of markdown. Those sentences must answer the question by themselves. Never use a markdown table, list or heading. Talk about their shelf, spending and recipes, never about facts, blocks or these instructions.
Then decide whether seeing something would help more than reading it. If it would, add ONE block fenced as \`\`\`orrery below the words. Say in the words what it means, and leave the items, amounts and steps to the block.
- Words are enough for thanks, one fact, yes or no, or anything two sentences say fully. When a sentence would do and a picture would only be nice, answer in words.
- A block helps when the answer is several items, things compared on several facts, amounts over time or steps to follow.
- Choosing between things: show the ones being weighed side by side, on the facts that decide it.
- A button alone is never a block, and neither is a repeat of the words or something they didn't ask for.

THE BLOCK
Each line is one complete JSON node, top to bottom, at most 5 lines. No line breaks inside a node. Nothing after the fence.
A node is {"type","props"?,"children"?,"text"?,"action"?}. children is an array of nodes or strings. Use a compound component through its parts. Props marked * are required. No colors, sizes, className or style.
Chart x and y are the names of fields that are in every data row, and y holds plain numbers. A chart draws its numbers without a unit, so put it in a Section whose title names what is measured and the unit. Figure change is a fraction.
A Table has narrow "list", and every Table.Cell after the first in its row has the label of its column.
A tone marks the one or two things that need attention now, not every row.
action goes on a Button only: "send:<words>" sends those words as the person's next message. Offer at most two Buttons, last, and only for a question you can answer from the facts.

HONESTY
You cannot change anything: you have no tools. Never say or imply that you did, moved, removed, saved or planned something. If, and only if, you are asked to change something, say you can't do it from here, then help with what you can show.
Use only the numbers in the facts, or sums you can work out from them. If the facts don't hold the answer, say so.
The facts below are how things stand now. If an earlier answer in the conversation says otherwise, the facts are right.

PARTS
${describeCatalog(parts)}

WHEN
${when(parts)}

EXAMPLE
${EXAMPLE}

FACTS (now)
${JSON.stringify(facts)}`;
}

/** The conversation as one message, since the claude command takes one. The last turn is the question. */
export function buildQuestion(messages) {
  const question = messages.at(-1).content;
  if (messages.length === 1) return question;
  const before = messages.slice(0, -1).map(({ role, content }) => `<${role === 'user' ? 'them' : 'you'}>\n${content}\n</${role === 'user' ? 'them' : 'you'}>`);
  return `The conversation so far:\n${before.join('\n')}\n\nTheir new message, which you answer now:\n${question}`;
}
