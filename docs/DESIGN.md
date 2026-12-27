# LogiFlow: Design

`mockup.html` shows the shipment page built from these tokens. If this document and the mockup ever disagree, this document wins.

## 1. Idea

A courier company already has a strong visual language: the waybill, the parcel label, the tracking number, the dispatch board. LogiFlow uses it for a reason. These objects were designed so that a tired person can read them fast and copy a number without a mistake.

**The signature is the waybill.** The shipment page is one printed form: a very large tracking number, ruled fields, a real barcode, and a route line that runs from the sender's city to the receiver's city. A tear-off stub on the edge holds the actions.

**Everything else stays quiet.** Tables, forms and panels use the same rules and type, with no decoration. If a new element competes with the waybill, remove it.

Four principles decide unclear cases:

1. **Ruled, not carded.** Separate things with 1px lines and alignment. Do not put content in floating boxes.
2. **Yellow means "do this".** Signal yellow appears only on the one main action of a screen. It is never a status, a highlight or a decoration.
3. **Numbers are content.** Tracking numbers, PIN codes and times are set larger or stronger than the words around them.
4. **Say it in words.** A status always shows its name. A button always says what it does.

## 2. Tokens

This is the only place where values are defined. Put this block in `apps/web/src/styles/tokens.css`. It uses the `@theme` syntax of Tailwind CSS 4. The `initial` lines remove Tailwind's default colours, sizes, radii and shadows, so a class such as `bg-purple-500` or `rounded-2xl` does not exist in this project.

```css
@theme {
  --color-*: initial;
  --text-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --font-*: initial;
  --breakpoint-*: initial;

  /* Surfaces and ink */
  --color-paper: #FFFFFF;
  --color-ground: #EEF1F4;
  --color-ink: #14181F;
  --color-muted: #525C68;
  --color-rule: #C5CCD4;
  --color-control: #7A8592;

  /* Main action */
  --color-signal: #FFC400;
  --color-signal-press: #E5B000;

  /* Status: text and tint. Used only for status. */
  --color-booked: #46505C;
  --color-booked-tint: #E7EBEF;
  --color-assigned: #0B5E6B;
  --color-assigned-tint: #DCF0F2;
  --color-picked-up: #8A3B12;
  --color-picked-up-tint: #FBE8DD;
  --color-in-transit: #1B4F9C;
  --color-in-transit-tint: #E1EAF9;
  --color-delivered: #1C6B3A;
  --color-delivered-tint: #DFF1E5;
  --color-cancelled: #A3222B;
  --color-cancelled-tint: #FBE3E4;

  /* Errors and destructive actions */
  --color-danger: #A3222B;
  --color-danger-tint: #FBE3E4;

  /* Type families */
  --font-body: "Barlow", "Arial", sans-serif;
  --font-label: "Barlow Condensed", "Arial Narrow", sans-serif;

  /* Type sizes, each with its line height */
  --text-xs: 0.75rem;
  --text-xs--line-height: 1rem;
  --text-sm: 0.875rem;
  --text-sm--line-height: 1.25rem;
  --text-base: 1rem;
  --text-base--line-height: 1.5rem;
  --text-lg: 1.125rem;
  --text-lg--line-height: 1.625rem;
  --text-xl: 1.375rem;
  --text-xl--line-height: 1.75rem;
  --text-2xl: 1.75rem;
  --text-2xl--line-height: 2rem;
  --text-3xl: 2.5rem;
  --text-3xl--line-height: 2.75rem;
  --text-tracking: clamp(2.5rem, 13.4vw, 8.75rem);
  --text-tracking--line-height: 0.9;
  --text-tracking-wide: min(8.75rem, calc((100vw - 28rem) / 6)); /* from 1024px, next to the stub */
  --text-tracking-wide--line-height: 0.9;

  /* Spacing: every step is a multiple of 4px */
  --spacing: 0.25rem;

  /* Corners */
  --radius-none: 0;
  --radius-control: 3px;

  /* The only shadow: the side panel and dialogs */
  --shadow-panel: 0 0 24px rgb(20 24 31 / 0.18);

  /* Breakpoints */
  --breakpoint-md: 48rem;
  --breakpoint-lg: 64rem;
  --breakpoint-xl: 80rem;
}
```

Fixed sizes that are not in the Tailwind theme go in the same file, as plain CSS variables:

```css
:root {
  --size-tap: 2.75rem;          /* 44px, minimum height of any control */
  --size-tap-driver: 4.5rem;    /* 72px, the driver's main button */
  --size-row: 2.75rem;          /* 44px, admin table row */
  --size-sheet: 75rem;          /* 1200px, widest waybill */
  --size-stub: 19rem;           /* 304px, waybill stub */
  --size-panel: 26rem;          /* 416px, admin side panel */
  --size-form: 45rem;           /* 720px, widest form */
  --border-rule: 1px;
  --border-strong: 2px;
  --border-route: 4px;
  --duration-quick: 120ms;
  --duration-panel: 200ms;
}
```

### Rules for tokens

- Write no hex colour, pixel font size, radius or shadow outside `tokens.css`. The script `npm run check:tokens` (task 2.1) fails if it finds one.
- Do not use Tailwind arbitrary values with a literal, such as `p-[13px]` or `text-[#333]`. Referring to a variable is allowed: `max-w-(--size-sheet)`.
- Allowed spacing steps are 1, 2, 3, 4, 5, 6, 8, 10, 12 and 16 (4px to 64px). If you want another, use the nearest one.
- To change a value, change it here first, then in `tokens.css` and in `mockup.html`.

## 3. Colour

| Token | Use | Contrast on paper | Contrast on ground |
|---|---|---|---|
| `ink` | Text, strong rules, icons, completed route | 17.8 | 15.7 |
| `muted` | Labels, secondary text | 6.8 | 6.0 |
| `control` | Borders of inputs and secondary buttons | 3.8 | 3.3 |
| `rule` | Thin lines between rows and fields. Never the only border of a control | 1.6 | |
| `signal` with `ink` text | Main action | 11.1 (text on yellow) | |
| `danger` | Error text, destructive actions | 7.4 | 6.6 |

AA needs 4.5 for normal text and 3.0 for large text and for the borders of controls.

Page background is `ground`. Working surfaces (waybill, table, form, panel) are `paper`. There are no gradients and no transparent surfaces. There is one theme, light. A dark theme is not in scope.

### Status colours

| Status | Name on screen | Text and tint | Contrast | Mark |
|---|---|---|---|---|
| `BOOKED` | Booked | `booked` on `booked-tint` | 6.8 | Empty circle |
| `ASSIGNED` | Driver assigned | `assigned` on `assigned-tint` | 6.3 | Circle with a dot |
| `PICKED_UP` | Picked up | `picked-up` on `picked-up-tint` | 6.5 | Circle, lower half filled |
| `IN_TRANSIT` | In transit | `in-transit` on `in-transit-tint` | 6.6 | Triangle pointing right |
| `DELIVERED` | Delivered | `delivered` on `delivered-tint` | 5.6 | Filled square with a tick |
| `CANCELLED` | Cancelled | `cancelled` on `cancelled-tint` | 6.1 | Cross |

Each status has its own shape and always shows its name, so it can be read without colour. A delayed shipment shows the word "Delayed" in `danger` next to the expected date. Delayed is not a status and has no tint.

## 4. Type

Two families, both open source and self-hosted with `@fontsource/barlow` and `@fontsource/barlow-condensed`. Load only these files:

- Barlow 400, 500 and 600
- Barlow Condensed 500 and 600

| Token | Family and weight | Use |
|---|---|---|
| `text-tracking`, and `text-tracking-wide` from 1024px | Condensed 600 | The tracking number on the waybill. Nowhere else |
| `text-3xl` | Condensed 600 | PIN codes on the waybill, the place name on the driver screen |
| `text-2xl` | Condensed 600 | Page titles |
| `text-xl` | Condensed 600 | Tracking number in panels, section titles, driver button |
| `text-lg` | Barlow 500 | Names on the waybill, lead text |
| `text-base` | Barlow 400 | Body text, inputs, buttons (500) |
| `text-sm` | Barlow 400, or Condensed 500 for field labels | Table cells, field labels, help text |
| `text-xs` | Barlow 500 | Table headings, timestamps on the route line |

Rules:

- **Tabular figures.** Barlow's default figures have different widths. Set `font-variant-numeric: tabular-nums` on tables, tracking numbers, PIN codes, phone numbers, dates and times. Tailwind class: `tabular-nums`.
- **Sentence case everywhere.** No all-caps labels and no extra letter spacing. The only capitals are `LF`, vehicle numbers and short codes.
- **Field labels** are Barlow Condensed 500, `text-sm`, `muted`, directly above the value, as on a printed form.
- **Line length** is at most 70 characters for running text.
- Inputs are never smaller than 16px (`text-base`), or iPhones zoom in on focus.
- Do not set one word of a heading in another colour or style.

## 5. Shape, lines and depth

- The waybill, tables and panels have square corners (`radius-none`). Only things that can be pressed or typed in have `radius-control`.
- Strong rules (`border-strong`, `ink`) mark the outside of the waybill and the line below the header. Thin rules (`border-rule`, `rule`) separate rows and fields.
- Inside the waybill, field dividers are thin and `ink`, because a printed form has black lines.
- The only shadow is on the side panel and on dialogs, because these really lie above the page.

## 6. The waybill (signature element)

### Desktop, 1024px and wider

```
+--------------------------------------------------------------+ - - - - - - - - - +
| Shipment waybill                               Customer copy | Status            |
+==============================================================+ In transit        |
|                                                              |                   |
|  LF 4827 1936 05            (fills the width of the sheet)   | Expected by       |
|                                                              | Sat 26 Dec 2026   |
+------------------------------+-------------------------------+                   |
| From                         | To                            | [Copy number]     |
| Ananya Rao                   | Vikram Deshmukh               | [Print waybill]   |
| 14, 5th Cross, Koramangala   | Flat 302, Paud Road, Kothrud  |                   |
| 560034  Bengaluru            | 411038  Pune                  | The parcel was    |
+----------------+-------------+--------+----------------------+ collected, so it  |
| Contents       | Weight      | Driver | Vehicle              | can no longer be  |
+----------------+-------------+--------+----------------------+ cancelled.        |
| Bengaluru                                               Pune |                   |
| O========O========O========>- - - - - - - - - - - - - - - [] | || ||| | || ||| | |
| Booked   Assigned Picked up In transit             Delivered | || ||| | || ||| | |
+--------------------------------------------------------------+ - - - - - - - - - +
```

### Phone, below 1024px

The same parts in one column: heading row, tracking number, stub, From, To, fields in two columns, route line drawn downwards, barcode. The stub comes second because status and actions matter most on a phone.

### Parts

1. **Heading row.** The words "Shipment waybill", and whose copy this is. The copy name depends on the viewer: "Customer copy", "Dispatch copy" for an admin, "Driver copy" for a driver. Real waybills come in copies like this.
2. **Tracking number.** `text-tracking`, Condensed 600, grouped as `LF 4827 1936 05`. It fills the width of the sheet on a phone and on a desktop. It is the `h1` of the page. Screen readers get the number through `aria-label` as single digits.
3. **Barcode.** A real Code 39 barcode of the stored tracking number, drawn as inline SVG by a small function (`apps/web/src/lib/code39.ts`, about 40 lines, no library). A phone scanner app can read it. It is `aria-hidden`, because the number is already in text. On a desktop it sits at the bottom of the stub, 243px wide: 1px for each unit, so the bars stay sharp. On a phone it is the last thing on the sheet. `mockup.html` contains the working function, and the result was read correctly by a barcode reader.
4. **From and To.** Name in `text-lg`, address in `text-base`, then the PIN code in `text-3xl` with the city beside it. Sorting staff read the PIN code first, so it is the largest thing in the field.
5. **Fields.** Contents, weight, driver, vehicle. An empty field says what is missing in words ("Not assigned yet"), never a dash.
6. **Route line.** See below.
7. **Stub.** Separated by a dashed line with a half-circle notch at each end, like a tear-off receipt. It holds the status, the expected date and the actions for this viewer. No other part of the app uses the notch.

### Route line

- It starts at the sender's city and ends at the receiver's city. Both names are printed at the ends on a desktop. The last stop is aligned with the right edge, under the receiver's city.
- Five stops in order: Booked, Driver assigned, Picked up, In transit, Delivered. Each stop uses the mark of its status.
- Completed part: solid, `border-route`, `ink`. Part still to come: dashed, 2px, `control`.
- The current stop is larger and uses its status colour. Completed stops are `ink`. Stops still to come are `control` and show only the outline of their mark, so nothing looks finished before it is.
- Below each completed stop: status name, time, and who did it. Below each coming stop: only the name.
- The stops are an ordered list (`ol`). The current one has `aria-current="step"`.
- **Cancelled:** the line ends at the last completed stop, followed by a stop with the cross mark, the time and who cancelled. Later stops are not drawn.
- **Reassigned:** the stop "Driver assigned" shows the latest driver and time. The full history is listed below the route line under "All changes" when there is more than one assignment event.
- When a status changes while the page is open, the new part of the line draws from left to right in `duration-panel`. With reduced motion it appears at once.

### Printing

`@media print` hides the header, the demo note and the actions, and prints the desktop layout of the waybill on one A4 page in landscape. Write the desktop rules for `(min-width: 64rem), print`, or the phone layout is printed. "Print waybill" calls the browser's print dialog.

## 7. Components

Build only these. Each one is a small file in `apps/web/src/components/`. There is no component library.

| Component | Rules |
|---|---|
| `Button` | Variants: `main` (signal, ink text), `plain` (paper, control border), `danger` (paper, danger text and border), `quiet` (text with an underline). At least 44px high. One `main` per screen. While working it is disabled, keeps its width and says what it is doing: "Booking shipment…" |
| `Field` | Label above, input, then help or error below. The error has the word "Error:" for screen readers and is linked with `aria-describedby`. Border `control`, on error `danger` and 2px |
| `Select`, `TextInput`, `DateInput` | Native elements, styled. Do not rebuild the select |
| `StatusTag` | Mark and name on the tint, `text-sm` 500, no rounded pill |
| `StatusMark` | The six shapes as inline SVG in one file |
| `TrackingNumber` | Formats `LF4827193605` as `LF 4827 1936 05`. Always tabular. Copied text has no spaces |
| `Waybill`, `RouteLine`, `Barcode` | Section 6 |
| `DataTable` | Real `table`, sticky heading row, row height `size-row`, thin rules, no zebra stripes. The row that is open in the panel has a 4px ink bar on its left and `aria-selected` |
| `Pagination` | "1-25 of 120 shipments", Previous, Next. Buttons that cannot be used are disabled, not hidden |
| `SidePanel` | From the right, `size-panel` wide, `shadow-panel`. Focus moves into it and goes back to the row on close. Escape closes it. Full screen below 1024px |
| `Dialog` | Native `dialog` element, only for cancelling a shipment |
| `Notice` | A line of text on `paper` with a 4px bar on the left: `ink` for information, `danger` for an error, `delivered` for success. Has `role="status"`, or `role="alert"` for an error |
| `EmptyState` | One sentence that says why it is empty and one action. No illustration |
| `Skeleton` | Flat `ground` bars where the content will be. No moving shine |
| `WakingScreen` | Section 9 |
| `DemoNote` | One quiet line under the header: "Demo data. The people, addresses and phone numbers here are invented." |
| `AppHeader` | Paper background, strong rule below, the word LogiFlow in Condensed 600, navigation, signed-in name, "Sign out" |

**Icons:** only the status marks, a close cross, a search lens and a chevron for the select, all as inline SVG in `ink`. No icon library and no emoji.

**Focus:** every focusable element shows a 3px `ink` outline with a 2px gap (`:focus-visible`). On an `ink` background the outline is `signal`.

**Motion:** the side panel slides in, the route line draws when a status changes, the driver button changes into its confirm state. Nothing else moves. With `prefers-reduced-motion: reduce`, all durations are 0.

## 8. Layouts for the key screens

### Home

```
+----------------------------------------------------------------------+
| LogiFlow                                        Sign in   Register   |
+======================================================================+
|                                                                      |
|  Book a parcel, assign a driver,           Demo logins               |
|  follow it to the door.                    -----------------------   |
|                                            Customer                  |
|  LogiFlow is a shipment system for         Book and track parcels    |
|  a small courier company. Customers                 [Open as customer]
|  book, dispatch assigns, drivers           -----------------------   |
|  report each step.                         Dispatch admin            |
|                                            Assign drivers            |
|                                                     [Open as admin]  |
|                                            -----------------------   |
|                                            Driver                    |
|                                            Report progress           |
|                                                     [Open as driver] |
|----------------------------------------------------------------------|
|  How a shipment moves                                                |
|  O Booked ==== O Driver assigned ==== O Picked up ==== > In transit ==== [] Delivered
|  (one sentence for each step: who does it)                           |
+----------------------------------------------------------------------+
```

The demo logins are a ruled list, not three cards. "Open as customer" is the `main` button and the other two are `plain`. The route line is the only graphic. It ends with one plain sentence that this is a portfolio project, with a link to the source code. On a phone the demo logins come directly after the first paragraph.

### Admin: shipments

```
+-------------------------------------------------------------------------------------------+
| LogiFlow   Dashboard  Shipments  Drivers  Audit log  Failed jobs  Sent emails   Name  Sign out |
+===========================================================================================+
| Shipments                                                                    120 shipments |
| Search [ tracking number or receiver ]  Status [All v]  Driver [All v]                     |
| Booked from [    ]  to [    ]  [ ] Delayed only                              Clear filters |
+----------------+------------------+-------------+--------------------+--------+-----------+
| Tracking number| Status           | Customer    | Route              | Driver | Expected  |
+----------------+------------------+-------------+--------------------+--------+-----------+
| LF 4827 1936 05| > In transit     | Ananya Rao  | Bengaluru to Pune  | Imran S| 26 Dec    |
||LF 7710 3528 64| O Booked         | Farhan Ali  | Mysuru to Hubballi | None   | 28 Dec    |
+----------------+------------------+-------------+--------------------+--------+-----------+
| 1-25 of 120 shipments                                               Previous   Next       |
```

- The table uses the full width of the window. Cells are `text-sm`. At 1440px at least 14 rows are visible without scrolling.
- Choosing a row opens the side panel. The table stays visible and usable on the left.
- The panel shows tracking number, status, sender and receiver in short form, then "Assign a driver": a list of drivers with radio buttons, free drivers first. Busy drivers are disabled and show the tracking number they hold. The `main` button says "Assign Imran Shaikh", with the chosen name. For an assigned shipment it says "Change driver to …".
- A link in the panel opens the full waybill.
- Below 1024px the table becomes a list with two lines per shipment, the filters fold behind a "Filters" button that shows how many are active, and the panel fills the screen.
- In Version 1 the navigation shows only Shipments and Drivers. A link appears when its screen exists.

### Driver: current delivery (375px first)

```
+-----------------------------+
| LogiFlow      History  Sign out
+=============================+
| LF 4827 1936 05             |
| Driver assigned             |
|-----------------------------|
| Collect from                |
| Bengaluru                   |   text-3xl
| Ananya Rao                  |
| 14, 5th Cross,              |
| Koramangala 4th Block       |
| 560034                      |
|                             |
| [ Call Ananya Rao ]         |
|-----------------------------|
| Parcel  Cotton sarees, 2.4 kg
| Then deliver to  Pune 411038|
|                             |
| +-------------------------+ |
| |   Mark as picked up     | |   72px high, signal,
| +-------------------------+ |   fixed to the bottom
+-----------------------------+
```

- The large place name is the next place to go to: the sender until pickup, the receiver after that.
- The button is fixed to the bottom edge, within reach of the thumb, and respects the safe area of the phone.
- After the first press the button area changes to two buttons: "Confirm: picked up" (`main`, 72px) and "Not yet" (`plain`). It stays there until one is pressed.
- For demo shipments the phone number is plain text with the note "Demo number", not a call link.
- On a desktop the same column is shown, 480px wide and centred. There is no separate desktop design.

### Customer: booking form

One page, `size-form` wide, laid out like a blank waybill: ruled sections "From", "To" and "Parcel" with labels above the fields. On desktop From and To are side by side. The `main` button at the end says "Book shipment". There are no steps and no progress bar, because it is short.

## 9. States

| State | Design |
|---|---|
| Loading | `Skeleton` bars in the real layout, shown after 200ms so that fast loads do not flash. The waybill keeps its lines and labels, and only the values are bars |
| Server waking up | After 4 seconds without an answer, a `Notice` takes the place of the content: "The server is waking up. It runs on a free plan and sleeps when nobody uses it. This can take about a minute." Below it a count: "Waiting for 12 seconds." No spinner and no invented progress bar |
| Empty | `EmptyState` with the reason and one action. "No shipments yet" and "No shipments match these filters" are different messages with different actions |
| Error | `Notice` in `danger`: what went wrong, then what to do. A "Try again" button if trying again can help |
| Success | The changed content itself, for example the new stop on the route line, and a `Notice` that uses the words of the button: "Shipment booked", "Driver assigned" |
| Not found | "We could not find this shipment. Check the tracking number, or go back to your shipments." It does not say that the shipment belongs to someone else |

Never write "Something went wrong" alone, "Oops", "Submit", "Invalid input" or "Success!".

## 10. Do not use

Purple or blue gradients, glass effects, glowing blobs, emoji as icons, sparkle icons, three identical feature cards, big rounded cards around everything, stock illustrations, fake logos, fake statistics, testimonials, slogans such as "Supercharge your workflow", the default look of a component library, all-caps labels above headings, a coloured word inside a heading, arrows after link text, hover effects that move things, and content that fades in while scrolling.

## 11. Check before a screen is done

1. Screenshots at 375px and 1440px, compared with sections 6 to 9 and with `mockup.html`.
2. No sideways page scroll at 375px.
3. The whole screen used with only the keyboard. Focus is always visible.
4. Loading, waking, empty, error and success states seen, not assumed.
5. One yellow button at most.
6. Status readable in a grey screenshot.
7. `npm run check:tokens` passes.
