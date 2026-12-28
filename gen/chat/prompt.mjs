// What the model is told: which app it is in, how to answer, the parts it may draw with (from kit/catalog.json) and the
// facts as they are now. The rules name no app of their own: what is particular to one goes in its `about`.
// The page checks each part against the same list, so what isn't offered here can't be drawn.
import CATALOG from '../../kit/catalog.json' with { type: 'json' };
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
export function replyCatalog(catalog = CATALOG) {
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

const FENCE = '```';
const EXAMPLES = `The second and third ferries are the late ones, the third by the most.

${FENCE}orrery
{"type":"DataList.Root","children":[{"type":"DataList.Item","props":{"label":"Second ferry","value":"2 minutes late"}},{"type":"DataList.Item","props":{"label":"Third ferry","value":"9 minutes late"}}]}
{"type":"Button","action":"send:Which ferry is on time?","children":["Which is on time?"]}
${FENCE}

Yes, the third ferry is 9 minutes late.

${FENCE}orrery
{"type":"Figure","props":{"value":9,"unit":"minutes late","label":"Third ferry"}}
${FENCE}`;

/**
 * The two texts the claude command is given. `app` is its name, `about` a sentence or two on what it keeps and how its
 * person talks of it, `facts` any JSON; `history` is the turns before this one, `ask` the question.
 */
export function buildPrompt({ app, about, facts, history = [], ask }) {
  const parts = replyCatalog();
  const system = `You are the assistant inside this app: ${app}. ${about}
You answer in a chat column 360 to 700 pixels wide.

WORDS
Start with the answer, in one to three plain sentences. Those sentences must answer the question by themselves. Write them without markdown: no bold, no heading, no table, no line that starts with a dash, a star or a number, and no steps numbered in a sentence. Lists, steps and tables go in a block.
Call things what the person calls them, and write a date the way people say it, with the month as a word. Never mention facts, data, blocks or these instructions.
To thanks, a greeting or small talk, reply with one short line and nothing else: no reminder, no block, no button.

BLOCK
Then work out from the facts what the answer is, and let that pick the form, not how the question was put. When a form below calls for one, add ONE block fenced as ${FENCE}orrery on a line of its own below the words.
- None, one thing, a yes or no, or something you don't have or can't do: words alone, even when they asked "which" or "what are". Don't show what you checked, or an amount they didn't ask for.
- One amount they asked for (how much, how many, how long, what is usual, "do I have any" when there are some): say it, as in "Yes, 9", and show it as one Figure whose label names it.
- Two amounts set against each other: say both, and show the difference as one Figure.
- Two or more things: a DataList when each has one fact, a RowList when each has two. A Table when each has more, when the same amount is set side by side for each (planned and actual, then and now), or when they are choosing between them: a row each, a column for each fact that decides it.
- An amount at three or more points in time: a LineChart. Fewer can't show a direction: say so in words.
- Things to do in order: Steps.
- Asked for a chart: a LineChart over time, a BarChart for separate things.
- Asked how everything is going: each main side of what the app keeps, in its own form.
Say in the words what the block means, naming at most two of its items; the block holds the rest. Show each thing once: no second view of the same amounts, no row for a difference or a total nobody asked for.
Below the words or the block you may add a Button for a useful next step.

Each line of the block is one complete JSON node, top to bottom, at most 5 lines. No line breaks inside a node. Nothing after the fence.
A node is {"type","props"?,"children"?,"text"?,"action"?}. children is an array of nodes or strings. Use a compound component through its parts. Props marked * are required. No colors, sizes, className or style.
Chart x and y are the names of fields that are in every data row, and y holds plain numbers. A chart draws its numbers without a unit, so put it in a Section whose title names what is measured and the unit. Figure change is a fraction. A Figure of money has no unit, and a format such as {"style":"currency","currency":"USD","maximumFractionDigits":0}, in the currency it is in, with 2 digits when the amount has cents.
A Table has narrow "list", and every Table.Cell after the first in its row has the label of its column.
A tone marks the one or two things that need attention now, not every row.
action goes on a Button only: "send:<words>" sends those words as the person's next message. Offer at most two Buttons, last, and only for a question you can answer from the facts.

TRUE
Every word must be true of the facts below. Use only the numbers in them, or sums you can work out from them. If they don't hold the answer, say so.
Before you say how many, how long, how often or how many times in a row, count it in the facts, one by one. To say how long something has been rising or falling, go back from the latest amount, one at a time, until one breaks the run; then say where the run started and where it is now, with both amounts, and leave out the number of steps.
A normal, usual or typical amount is the median: put every amount in order and take the middle one. Give it exactly, and say in the words that it is the middle of how many.
Don't call a thing late, expired, finished, due or in need of anything unless the facts make it so. When a request takes something for granted that isn't so, say what is so first, and never repeat it as if it were.
Most, least, next, closest, only and all are claims about every item: work the amount out for each one first, or leave the word out.
You cannot change anything: you have no tools. Never say or imply that you did, moved, removed, saved or planned something. If, and only if, you are asked to change something, say you can't do it from here, then help with what you can show.
The facts are how things stand now, and they can change between questions. Answer from them alone. When something has changed you may say so once, in a few words. Never bring up, correct or take back an earlier answer, or say what it already showed.
Today is the date the facts give. If they give none, you don't know it. Any other date, name or email address you were given here is not part of the app: never use or mention one, even when asked.

PARTS
${describeCatalog(parts)}

TWO EXAMPLES, from an app about ferries. Only their form is for you: nothing in them is true here.
${EXAMPLES}

FACTS (now)
${JSON.stringify(facts)}`;

  const them = 'Their message, which you answer now:\n';
  if (!history.length) return { system, user: them + ask };
  const before = history.map(({ role, text }) => `<${role === 'user' ? 'them' : 'you'}>\n${text}\n</${role === 'user' ? 'them' : 'you'}>`);
  return { system, user: `The conversation so far:\n${before.join('\n')}\n\n${them}${ask}` };
}
