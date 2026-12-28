// The facts the chat answers from, to read and to change. No code: a shelf, a list of weeks and two recipes.
import { useRef, type ReactNode } from "react";
import { Button, Field, IconButton, Input, Tabs, Textarea } from "../../kit";
import type { Item, Kitchen, Recipe } from "./kitchen";

/** Digits, and a minus in front for something past its day. */
const digits = (text: string) => text.replace(/(?!^-)\D/g, "").slice(0, 5);

type Change = (next: Partial<Kitchen>) => void;
const at = <T,>(all: T[], i: number, next: Partial<T>) => all.map((one, j) => (j === i ? { ...one, ...next } : one));

function Shelf({ shelf, change }: { shelf: Item[]; change: Change }) {
  const rows = useRef<HTMLDivElement>(null);
  // Focus follows: to the new row's name, or from a row that went to the one in its place.
  const focusSoon = (find: (rows: HTMLElement) => HTMLElement | null | undefined) =>
    requestAnimationFrame(() => rows.current && find(rows.current)?.focus());
  const set = (i: number, next: Partial<Item>) => change({ shelf: at(shelf, i, next) });
  const add = () => {
    const id = Math.max(-1, ...shelf.map((row) => row.id)) + 1;
    change({ shelf: [...shelf, { id, item: "", amount: "", days: "" }] });
    focusSoon((el) => [...el.querySelectorAll<HTMLElement>("[data-name]")].at(-1));
  };
  const remove = (i: number) => {
    change({ shelf: shelf.filter((_, j) => j !== i) });
    focusSoon((el) => {
      const bins = el.querySelectorAll<HTMLElement>("[data-bin]");
      return bins[Math.min(i, bins.length - 1)] ?? el.querySelector<HTMLElement>("[data-add]");
    });
  };
  return (
    <div ref={rows}>
      <div className="facts-row facts-heads" aria-hidden="true">
        <span>Item</span>
        <span>Amount</span>
        <span>Days left</span>
      </div>
      {shelf.map(({ id, item, amount, days }, i) => {
        const name = item.trim() || "New item";
        return (
          <div key={id} className="facts-row" role="group" aria-label={name}>
            <Input size="s" data-name="" aria-label="Item" value={item} onValueChange={(v) => set(i, { item: String(v) })} />
            <Input size="s" aria-label={`Amount, ${name}`} value={amount} onValueChange={(v) => set(i, { amount: String(v) })} />
            <Input
              size="s"
              className="facts-number"
              inputMode="numeric"
              aria-label={`Days left, ${name}`}
              value={days}
              onValueChange={(v) => set(i, { days: digits(String(v)) })}
            />
            <IconButton
              data-bin=""
              icon="trash"
              size="s"
              variant="quiet"
              tone="negative"
              aria-label={`Remove ${name}`}
              onClick={() => remove(i)}
            />
          </div>
        );
      })}
      <Button data-add="" size="s" className="facts-add" onClick={add}>
        Add an item
      </Button>
    </div>
  );
}

function Spending({ spending, change }: Pick<Kitchen, "spending"> & { change: Change }) {
  return (
    <div>
      <div className="facts-week facts-heads" aria-hidden="true">
        <span>Week of</span>
        <span>Dollars</span>
      </div>
      {spending.map(({ week, dollars }, i) => (
        <div key={week} className="facts-week">
          <span>{week}</span>
          <Input
            size="s"
            className="facts-number"
            inputMode="numeric"
            aria-label={`Dollars, week of ${week}`}
            value={dollars}
            onValueChange={(v) => change({ spending: at(spending, i, { dollars: digits(String(v)) }) })}
          />
        </div>
      ))}
    </div>
  );
}

function Recipes({ recipes, change }: Pick<Kitchen, "recipes"> & { change: Change }) {
  return (
    <div className="facts-recipes">
      {recipes.map((recipe, i) => {
        const field = (key: keyof Recipe, label: string, clean = (text: string) => text): ReactNode => (
          <Field.Root>
            <Field.Label>{label}</Field.Label>
            <Input
              inputMode={clean === digits ? "numeric" : undefined}
              value={recipe[key]}
              onValueChange={(v) => change({ recipes: at(recipes, i, { [key]: clean(String(v)) }) })}
            />
          </Field.Root>
        );
        return (
          <div key={i} role="group" aria-label={`Recipe ${i + 1}`} className="facts-recipe">
            {field("name", "Recipe")}
            <div className="facts-pair">
              {field("minutes", "Minutes", digits)}
              {field("serves", "Serves", digits)}
            </div>
            {field("needs", "Uses")}
            <Field.Root>
              <Field.Label>Steps, one on each line</Field.Label>
              <Textarea
                autoResize
                rows={3}
                value={recipe.steps}
                onValueChange={(steps) => change({ recipes: at(recipes, i, { steps }) })}
              />
            </Field.Root>
          </div>
        );
      })}
    </div>
  );
}

export function Facts({ kitchen, change }: { kitchen: Kitchen; change: Change }) {
  return (
    <Tabs.Root defaultValue="shelf">
      <Tabs.List aria-label="Facts">
        <Tabs.Tab value="shelf">Shelf</Tabs.Tab>
        <Tabs.Tab value="spending">Spending</Tabs.Tab>
        <Tabs.Tab value="recipes">Recipes</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="shelf">
        <Shelf shelf={kitchen.shelf} change={change} />
      </Tabs.Panel>
      <Tabs.Panel value="spending">
        <Spending spending={kitchen.spending} change={change} />
      </Tabs.Panel>
      <Tabs.Panel value="recipes">
        <Recipes recipes={kitchen.recipes} change={change} />
      </Tabs.Panel>
    </Tabs.Root>
  );
}
