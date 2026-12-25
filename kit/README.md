# The Orrery kit

Parts for a React app: buttons, fields, dialogs, menus, tables, charts, chat, voice, layout. Plain CSS over design tokens, behavior on [UI SDK](https://www.npmjs.com/package/@ui-sdk/react).

The kit is not on npm yet: `npm install orrery-ui` brings Iris only. You copy the kit into your app, and the copy is yours to change.

## Set it up

You need React 19. From your app's folder:

```bash
git clone --depth 1 https://github.com/seansmithworks/orrery-ui ../orrery-ui
node ../orrery-ui/scripts/add-kit.mjs
npm install --save-exact @ui-sdk/react@0.1.0-beta.7 @ui-sdk/core@0.1.0-beta.7
```

This makes `src/orrery` (or `orrery`, in an app with no `src`). `--brand launch` picks another brand, and `--help` lists them.

Install both UI SDK packages at these exact versions. With only the first, npm adds the newest `@ui-sdk/core`, and parts throw `Cannot read properties of undefined (reading 'state')` as they render.

Then two changes, by framework.

**Vite.** In `src/main.tsx`, replace `import "./index.css"` with `import "./orrery/orrery.css"`, and take `import "./App.css"` out of `src/App.tsx`.

**Next, app router.** In `app/layout.tsx`, replace `import "./globals.css"` with `import "../orrery/orrery.css"`.

The template's own stylesheet has to go, or lose its reset. The kit's rules sit in a cascade layer, so your CSS always wins over them, and a rule like `* { padding: 0 }` takes the padding out of every part.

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

## Server components

Parts written with a dot, like `Dialog.Root`, need `"use client"` at the top of the file that uses them. Without it Next stops with "Element type is invalid", because a server file can't look inside a client part. `Card`, `DataList`, `RowList` and `Table` are the exceptions. Parts with no dot, like `Button`, work in a server file.

Every part renders on the server.

## Dark mode

It follows the system. To set it yourself, put `data-theme="dark"` or `data-theme="light"` on the `<html>` element.

## A colored block

`Ground` is a solid block of the brand's accent, for the one thing a screen asks for. Put any part on it and set nothing: buttons, fields, links and rings take colors worked out for that block, in light and dark.

```tsx
<Ground render={<section />} aria-labelledby="dock">
  <Heading level={2} id="dock">Dock at 6:40</Heading>
  <Button variant="primary">Start docking</Button>
</Ground>
```

A menu, popover, dialog, select list, tooltip or toast opened from it has its normal colors. For a block that runs edge to edge, or a `Panel` or `Section` you already have, set `data-ground="accent"` on the element: it gets the colors, and keeps its own padding and corners. In your own CSS on the block, read the same roles as ever (`var(--text)`, `var(--page)`). It needs the brand's `<brand>.system.css`.

## Your own CSS

Any rule of yours outside a layer wins over the kit, whatever its specificity. If you use layers, name the kit's first: `@layer orrery-page, ui-sdk, orrery.kit, app;`.

## Plain HTML

The look works with no React. Copy the kit the same way, link the one stylesheet and write the classes. Anything that opens, moves or answers the keyboard needs the React parts.

```html
<link rel="stylesheet" href="orrery/orrery.css" />

<button class="orr-button" data-variant="primary" type="button">
  <span class="orr-button__label">Save</span>
</button>
```

## The parts

Each folder in `kit/` holds a part, its CSS and a `.example.tsx` to copy from. Props are typed and described in the source, and `kit/index.ts` is the full list.

| For | Parts |
| --- | --- |
| Actions | `Button`, `IconButton`, `Menu`, `Toolbar` |
| Forms | `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`, `Switch`, `Chip` |
| Over the page | `Dialog`, `Popover`, `Tooltip` |
| Getting around | `Tabs`, `TabBar`, `Sidebar`, `NavList` |
| Data | `Table`, `DataList`, `RowList`, `Figure`, `BarChart`, `LineChart`, `Sparkline` |
| Chat and voice | `Thread`, `Message`, `Composer`, `CodeBlock`, `Voice` |
| Words and pictures | `Heading`, `Text`, `Prose`, `Callout`, `Icon`, `Image`, `Separator` |
| Layout | `AppShell`, `Page`, `PageHeader`, `Section`, `Panel`, `Ground`, `Card`, `Stack`, `Split`, `Grid` |
