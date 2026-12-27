# Building with Orrery

Orrery is copied into this folder: React parts, one brand ({{brand}}) and an example of each part. It sits next to whatever else this app uses and changes none of it.

## Before you write a screen

**A chat with an AI or a bot:** don't build one from parts, and don't read the part folders. Run this from the app's folder, then do what it prints:

```bash
node {{add}} {{folder}} --job chat
```

It copies a finished chat screen. `{{dir}}/jobs/chat/chat.md` then has the rest. For any other screen:

1. Find each part in [PARTS.md](PARTS.md): what it is, when to use it, when not to.
2. Open that part's folder in `kit/`. Read `<Part>.example.tsx` and copy its shape. `<part>.catalog.json` has every prop and value. Don't guess a prop.
3. Import from this folder: `import { Button, Field } from "…/{{dir}}"`. The stylesheet comes with it.

## Which part

| The screen needs | Use |
| --- | --- |
| A chat with an AI or a bot | The finished screen: the `--job chat` command above, not `Thread`, `Message` and `Composer` |
| A whole new page in the app's own frame | `Page`, with `PageHeader` first, then a `Section` for each group |
| A new app with its own navigation | `AppShell` with `Sidebar` and `NavList`, then `Page` |
| Settings, sign in, anything saved together | `Form`, with a `Field` around each control |
| One of a few, all visible | `Radio`. From a list: `Select` |
| On or off | `Switch` when it's a setting, `Checkbox` when it's a choice in a form |
| Label and value pairs | `DataList`. Rows you open: `RowList`. Columns to compare: `Table` |
| Records with three or more facts each: API keys, invoices, deployments | `Table` with `narrow="list"`: columns when wide, labeled facts on a phone. Copy `kit/table/KeyList.example.tsx` |
| A list to manage with one or two facts each: members, devices | `RowList` with `actions` on each row. Copy `kit/datalist/MemberList.example.tsx` |
| An answer before going on | `Dialog`. Actions on one thing: `Menu` |
| "Saved", with a way back | `Toast`. A message that stays: `Callout` |
| Nothing to show yet | `EmptyState` |

A settings page is `kit/section/Section.example.tsx` inside a `Page`, with `kit/form/Form.example.tsx` for what is saved together. A list page, with its header, its dialogs and what they say after, is `kit/datalist/MemberList.example.tsx`, or `kit/table/KeyList.example.tsx` when it's a table.

## The rules that matter

- A page has one `<main>`. `Page` doesn't add it: write `<Page render={<main />}>`, unless `AppShell` or the app's layout already puts a `<main>` around the page.
- One `variant="primary"` button per view. An action that destroys something takes `tone="negative"`: a red word where it stands alone, solid red on the button that confirms. In a list where every row has one, use a quiet icon, `<IconButton icon="trash" size="s" variant="quiet" tone="negative" aria-label="Remove Priya Raman" />`, or an item in the row's `Menu`.
- Every control sits in `Field.Root` with a `Field.Label`. An `IconButton` needs an `aria-label`.
- Space, color and type come from the brand's variables, never a number or a hex: `var(--space-16)`, `var(--text-muted)`, `var(--layer-1)`. They are listed in `{{dir}}/brand/`. Lay things out with `Stack`, `Grid` and `Split`, which take their gaps from the same scale.
- A key, a token, a hash or an id people paste goes in `<code>`: in a `Table`, a `RowList` or a `DataList` that is the brand's fixed-width font. Amounts, dates and invoice numbers stay as they are.
- Don't restyle a part to make it look different. Pick another variant, or change the brand. For a one-off, a Tailwind utility or a class of your own on the part wins.
- Keep to one set of parts in a view. If the page is built from the app's own buttons and cards, add to it with those.
- Names with a dot, such as `Dialog.Root`, need `"use client"` at the top of the file in Next. `Card`, `DataList`, `RowList` and `Table` don't.
- `Toast` needs its region in the app once, at its root. See below for a layout that runs on the server, as Next's does.
- What you put inside an Orrery part takes that part's text color and font, as in any container.

## Toasts in Next

Next's root layout runs on the server and can't use a name with a dot, and `"use client"` there breaks its `metadata`. Give the region a file of its own, such as `app/toasts.tsx`:

```tsx
"use client";

import { Toast } from "…/{{dir}}";

export function Toasts() {
  return <Toast.Region />;
}
```

Then put `<Toasts />` last in the layout's `<body>`, after `{children}`. Leave the rest of the layout as it is.

## Your brand

The look is in `{{dir}}/brand/`. {{edit}}

To give the app its own brand, from the app's folder:

```bash
node <orrery-ui>/tokens/new-brand.mjs --mine --page "#f4f7f2" --text "#17261f" --accent "#0f6b52" --font "Karla" --corners 10
node <orrery-ui>/scripts/add-kit.mjs {{folder}} --brand ./brand
```

Use the colors and typeface the app already has; `--help` lists the other answers. A pale accent is taken as it is: it stays the fill, and rings, thin marks and edges get a line color worked out from it (`accent-line`). Words that can't be read are refused with ones that pass: ask the person before taking them. Running `add-kit.mjs` again rebuilds from your source folder, and leaves alone every file of the copy you changed; `--status` lists them. A brand file you edited stays yours when you switch brand and back.

To recolor one section, set all of these on it. Set each pair together: the fill, the words on it (`--orrery-on-accent`, `--orrery-on-selected`) and the line color (`--orrery-accent-line`: focus rings and the button's edge; `--orrery-selected-line`: ticked boxes' edges, tab and chart lines). The `-state` lines drop the black or white shade your own brand may put on hover and press. The line color must show on your page at 3:1, so under dark mode give a lighter one.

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

Dark mode follows the system, or the app's `class="dark"` or `data-theme="dark"`. Which one was read from the app's CSS when Orrery was added; `--dark system` or `--dark app` changes it.

## Check it before you say it's done

1. The app builds and type-checks.
2. Open the page in light, in dark, and 390px wide. Nothing scrolls sideways, nothing is cut off.
3. Go through it with Tab: everything you can press shows a ring, and every field says its name.
4. Look at a page that was there before. It hasn't changed.

## Before you reply

Run this from the app's folder, with the app running and the address of the screen you made:

```bash
node {{check}} http://localhost:3000/your-screen --has "a word only your finished screen shows"
```

1. It waits for your words to show, draws the page on a phone and a desktop, lists what is wrong and saves pictures with each problem numbered. It clicks nothing; `--open` also opens menus and dialogs (localhost only).
2. Fix everything marked "Fix". Read each "Look at" against the picture, and fix it if you agree.
3. Run it again until nothing is left to fix.
4. Show the person the marked picture from your first run (each run keeps its own pictures and prints where), and say in one line what you did: "found four problems, fixed four".

"Nothing to fix" is about readability, names, focus and layout. It can't tell whether the screen looks good or says true things: look at the picture yourself. Without `--has` a page never passes. Pick words only your finished screen has, not ones a loading, sign-in or error screen would also show. If it says your screen didn't appear, or that something wasn't checked, say that too.
