# The Orrery kit

Parts for a React app: buttons, fields, dialogs, menus, tables, charts, chat, voice, layout. Plain CSS over design tokens, behavior on [UI SDK](https://www.npmjs.com/package/@ui-sdk/react).

The kit is not on npm yet: `npm install orrery-ui` brings Iris only. You copy the kit into your app, and the copy is yours to change.

## Add it to your app

You need React 19. From your app's folder:

```bash
git clone --depth 1 https://github.com/seansmithworks/orrery-ui ../orrery-ui
node ../orrery-ui/scripts/add-kit.mjs
```

This makes `src/orrery` (or `orrery`, in an app with no `src`) and installs what the parts run on, `@ui-sdk/react@0.1.0-beta.7` and `@ui-sdk/core@0.1.0-beta.7`, exactly those. The pages you have keep their look, with Tailwind v4 and shadcn/ui too. `--brand launch` picks another brand, and `--help` lists them. If your app runs ESLint, add the folder to its ignores.

Now use a part. This is a whole `src/App.tsx`; in Next's `app/page.tsx` the folder is `"../orrery"`:

```tsx
"use client";

import { Button, Dialog } from "./orrery";

export default function App() {
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button variant="primary" />}>Rename</Dialog.Trigger>
      <Dialog.Popup>
        <Dialog.Header>
          <Dialog.Title>Rename this board</Dialog.Title>
          <Dialog.CloseIcon />
        </Dialog.Header>
        <Dialog.Actions>
          <Dialog.Close render={<Button />}>Cancel</Dialog.Close>
        </Dialog.Actions>
      </Dialog.Popup>
    </Dialog.Root>
  );
}
```

The stylesheet comes with the import. Next's older `pages` folder allows that only in `_app`: take the first line out of `orrery/index.ts` and import `orrery/orrery.css` there.

## A chat

`node ../orrery-ui/scripts/add-kit.mjs --job chat` also copies a finished chat screen and prints the page to paste. `jobs/chat/chat.md`, in the copy, says where to put it and how to connect a model.

## Your brand

Have colors and a typeface already? Say them once, from your app's folder:

```bash
node ../orrery-ui/tokens/new-brand.mjs --mine \
  --page "#f4f7f2" --text "#17261f" --accent "#0f6b52" \
  --font "https://fonts.googleapis.com/css2?family=Karla:wght@400;500;600;700&display=swap" --corners 10
node ../orrery-ui/scripts/add-kit.mjs --brand ./brand
```

The first command writes `brand/`, your brand's source, with light and dark. The second builds it and copies it in with the kit. Both need only Node: nothing to install in `orrery-ui`.

- `--page`, `--text`, `--accent`: the color behind everything, of words, and your own color, as hex. Buttons and ticked boxes are filled with your color exactly.
- `--font`, `--heading-font`: a name your app already loads, a web address, or a `.woff2`, `.woff`, `.ttf` or `.otf` file. For a file, write its path, such as `--font ./fonts/MyFont-Regular.woff2`, and repeat the flag for more weights. The second is optional.
- `--corners`: how round a button or field is, in pixels.
- `--on-accent`, optional: the color of words on the accent.
- `--dark-page`, `--dark-text`, `--dark-accent`, `--dark-on-accent`, optional: your dark mode. What you leave out is worked out from the light colors.

Your color may be pale (a yellow, a pink, a lime). It stays the fill, and a second color, the line color, is worked out from it for the focus ring, tab lines, chart lines and the edges of fills. Ticked boxes and switches keep that edge. The main button and a pressed toggle are edged too; set `"accent-edge"` to `0` in `brand/brand.tokens.json` to leave theirs off.

Dark mode keeps your color and moves only the line color; a colored page, such as a red one, stays that color, deeper. The one exception is a color with no hue that would disappear into the page (a black in dark, a white on a light page): your text color stands in, and `--dark-accent` or `--light-accent` keeps the exact one.

Your colors and fonts are used as you give them. If one can't be read, nothing is written, and the message says which and names the nearest color that works. A page that is already dark makes a dark brand, unless you give both `--dark-page` and `--dark-text`.

To change something later, edit `brand/` and run `add-kit.mjs` again: it remembers where your brand is. A color is `"#rrggbb"`. Keep `brand/` in your repo; the copy in `src/orrery` is made from it.

## Your coding agent

The copy brings a one-page guide (`orrery/AGENTS.md`), a list of every part and when to use it (`PARTS.md`), and each part's props and example. Claude Code finds them through a skill in `.claude/skills/orrery`. For other agents, add `--agents`: it puts a short section in your `AGENTS.md` or `CLAUDE.md` and leaves the rest of the file alone.

## Check a finished screen

`check-app` draws any page, Orrery or not, on a phone and a desktop, says what is wrong in plain words and saves pictures with each problem marked. From your app's folder, with the app running:

```bash
node ../orrery-ui/scripts/check-app.mjs http://localhost:3000 --has "words only your finished screen shows"
```

It waits up to 15 s for those words, then checks. Without `--has` it still reports, but never says a page passed. It uses your app's Playwright, or else Orrery's; if neither has a browser it says which command to run.

It opens the page as any visit would, so whatever the page does while it loads, it does. Once the screen is there, nothing is sent any more: only GET and HEAD requests leave, with no socket message and no beacon, from the page, its frames or its workers, and the page can start no new worker. WebRTC is not held back. A cover that lets clicks through (`pointer-events: none`) is not noticed, and a cookie banner over your words wherever the page is scrolled counts as hiding them. Pictures and code the page still loads by GET after a scroll or a key press do go out. It clicks nothing (`--open` opens menus and dialogs, on localhost only) and sends no form. `--help` lists the rest. Your agent's guide tells it to run this before it replies.

## A new app that is all Orrery

Import `page.css` as well: it gives the page itself the brand's background, text and font.

**Vite.** In `src/main.tsx`, replace `import "./index.css"` with `import "./orrery/page.css"`, and take `import "./App.css"` out of `src/App.tsx`.

**Next, app router.** In `app/layout.tsx`, replace `import "./globals.css"` with `import "../orrery/page.css"`.

That drops the template's stylesheet, and Tailwind with it if Tailwind loads there. To keep Tailwind, leave the import and add `page.css` next to it.

## Your CSS and the kit's

Your resets and base styles, then the kit, then your utilities, then your own classes: each wins over the one before, whichever file loads first.

- The script reads the order of your CSS layers from your stylesheets and keeps it. If it can't tell, it copies nothing and says what to do; `--layers "reset, theme, base, components, utilities"` gives the order yourself. A stylesheet from the web isn't read: the script takes it to set no layers, and names it at the end so you can check.
- A Tailwind v4 utility or one class of yours on a part wins.
- A rule about plain tags, such as `* { padding: 0 }` or `button { border: 0 }`, never reaches a part. One with a state, such as `button:hover`, still can: give it a class.
- The brand's variables start with `--orrery-` in the copy, so yours keep their names: this repo's `--accent` is `--orrery-accent` there.
- To recolor one section, set all of these on it. Set each pair together: the fill, the words on it (`--orrery-on-accent`, `--orrery-on-selected`) and the line color (`--orrery-accent-line`: focus rings and the button's edge; `--orrery-selected-line`: ticked boxes' edges, tab and chart lines). The `-state` lines drop the black or white shade your own brand may put on hover and press. The line color must show on your page at 3:1, so under dark mode give a lighter one.

  ```css
  .promo {
    --orrery-accent: #0b1f3a;
    --orrery-on-accent: #ffffff;
    --orrery-accent-line: #0b1f3a;
    --orrery-selected: #0b1f3a;
    --orrery-on-selected: #ffffff;
    --orrery-selected-line: #0b1f3a;
    --orrery-accent-state: initial;
    --orrery-selected-state: initial;
    --orrery-toggle-state: initial;
  }
  ```

Tailwind v3 puts its utilities in no layer. They win over the kit too, but so does its reset for buttons, so use v4.

## Dark mode

It follows whatever your app does. If your CSS has a dark class or `data-theme`, so do the parts; if not, they follow the system. `--dark app` or `--dark system` settles it. On its own, put `data-theme="dark"` or `data-theme="light"` on the `<html>` element. The brand `solar` is dark in both.

## A colored block

`Ground` is a solid block of the brand's accent, for the one thing a screen asks for. Put any part on it and set nothing: buttons, fields, links and rings take colors worked out for that block, in light and dark.

```tsx
<Ground render={<section />} aria-labelledby="dock">
  <Heading level={2} id="dock">Dock at 6:40</Heading>
  <Button variant="primary">Start docking</Button>
</Ground>
```

A menu, popover, dialog, select list, tooltip or toast opened from it has its normal colors. For a block that runs edge to edge, or a `Panel` or `Section` you already have, set `data-ground="accent"` on the element: it gets the colors, and keeps its own padding and corners. In your own CSS on the block, read the same roles as ever (`--orrery-text`, `--orrery-page`).

- For the whole page, set it on `<body>`. On `<html>` it does nothing, because the brand's own colors are set there.
- A brand with no block (its words would not read on one, as on some red pages) leaves a plain page: `Ground` and `data-ground="accent"` change nothing there.
- The block's colors are worked out when the brand is built, so that each one is sure to read. Changing `--orrery-accent` in your CSS leaves the block as it was. Set `accent` and `on-accent` in this repo's `tokens/brands/<name>/modes/` instead, run `npm run tokens:build`, then run the copy command again.

## Bring it up to date

Run the same command again. It renews every file you haven't touched, and names the ones you changed, which stay as they are. `--status` only lists them. `--force` overwrites them. If anything fails halfway, every file goes back to how it was. It never writes outside your app, also not through a link, and ends with a list of the files it changed outside its folder.

A copy with no `orrery.json` in it came from an older script, which couldn't tell your edits from its own files. The command stops and lists what it would replace. `--force` goes ahead, and keeps what was there in `orrery-before`. The brand's variables have the names above from then on, and the page's background, text and font are in `page.css`.

## Server components

Parts written with a dot, like `Dialog.Root`, need `"use client"` at the top of the file that uses them. Without it Next stops with "Element type is invalid", because a server file can't look inside a client part. `Card`, `DataList`, `RowList` and `Table` are the exceptions. Parts with no dot, like `Button`, work in a server file. For toasts in Next's root layout, give `Toast.Region` a small client file of its own: `orrery/AGENTS.md` has it.

Every part renders on the server.

## Plain HTML

The look works with no React. Copy the kit the same way, link `page.css` in the folder it names (`src/orrery` if you have a `src`), and write the classes. Anything that opens, moves or answers the keyboard needs the React parts.

```html
<link rel="stylesheet" href="orrery/page.css" />

<button class="orr-button" data-variant="primary" type="button">
  <span class="orr-button__label">Save</span>
</button>
```

## The parts

Each folder in `kit/` holds a part, its CSS, its props (`.catalog.json`) and an example to copy from (`.example.tsx`). `kit/datalist/MemberList.example.tsx` is a whole page, a team's members; `kit/table/KeyList.example.tsx` is another, a project's API keys. `kit/index.ts` is the full list.

| For | Parts |
| --- | --- |
| Actions | `Button`, `IconButton`, `Menu`, `Toolbar` |
| Forms | `Form`, `Field`, `Input`, `NumberInput`, `SearchField`, `Textarea`, `Select`, `Checkbox`, `CheckboxGroup`, `Radio`, `Switch`, `Chip` |
| Over the page | `Dialog`, `Popover`, `Tooltip`, `Toast` |
| Getting around | `Tabs`, `TabBar`, `Sidebar`, `NavList`, `Steps` |
| Data | `Table`, `DataList`, `RowList`, `Figure`, `Gauge`, `BarChart`, `LineChart`, `Sparkline`, `EmptyState` |
| Chat and voice | `Thread`, `Message`, `Composer`, `CodeBlock`, `Voice` |
| Words and pictures | `Heading`, `Text`, `Prose`, `Callout`, `Icon`, `Image`, `Avatar`, `Separator` |
| Layout | `AppShell`, `Page`, `PageHeader`, `Section`, `Bleed`, `Panel`, `Ground`, `Card`, `Stack`, `Split`, `Grid` |
