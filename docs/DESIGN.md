# Ebb: Design

## Voice

Calm, exact, institutional. A trading terminal, not a meme. Short labels, real numbers, no exclamation marks.

- Headline: Sell size on Monad without moving the market.
- Sub: Large orders leave the book slowly, one slice at a time, with a limit price you set.

## Tokens

| Token | Value | Use |
|---|---|---|
| `--bg` | #0B1220 | Page background |
| `--surface` | #121A2B | Cards, tables |
| `--border` | #1F2A40 | Dividers |
| `--text` | #E6EAF2 | Primary text |
| `--muted` | #8A94A8 | Labels, secondary text |
| `--accent` | #3FC1C9 | Fills, progress, primary buttons |
| `--danger` | #E5484D | Skipped slices, cancel, errors |

No gradients, no emojis, no shadows beyond a 1px border.

Type: Inter for interface text, JetBrains Mono for every number, price, address and block height. Sizes 13 / 15 / 20 / 32 / 48.

Spacing: 4px base, 16px page gutter on mobile, 1120px max content width.

## Logo

Lowercase "ebb" in Inter Semibold, with one thin line underneath that tapers to nothing on the right, like a tide pulling out. Single colour, accent on dark.

## Screens

### Landing
- Hero: headline, sub, Launch app button.
- Stat strip: "~16.6B MON unlocks from late November", "200 MON minimum slice on Kuru", "0 bps Kuru fees".
- How it works, three steps: deposit and set rules, Ebb sells one slice per interval on Kuru, cancel or withdraw any time.
- Screenshot of the live order screen.

### New order
Fields: amount (MON), slice size (MON, min 200), interval (seconds), limit price (USDC).
Preview panel, updated as you type:
- Slices and total duration
- Current best bid
- Estimated price of selling everything at once, and the gap to the current bid
- Warning in danger colour if the limit is above the current bid ("first slice will be skipped")
Primary button: Create order.

### Live order
- Progress bar in accent, with "sold X of Y MON".
- Three numbers in mono: average fill price, arrival price, estimated impact avoided.
- Next slice countdown.
- Fills table: slice, block, MON, USDC, price, tx link. Skipped slices in danger colour with reason.
- Cancel button (danger outline). Withdraw proceeds button.

### History
Table of the connected wallet's orders: id, status, sold / total, average price, created.

## States

- No wallet: connect prompt on app screens, landing works without one.
- Wrong network: one-click switch to Monad (chain 143).
- Pending transaction: button shows spinner and disables.
- Empty history: one line and a link to create an order.
- RPC failure: inline error with retry, never a blank screen.

## Accessibility

Contrast at least 4.5:1 for text, focus rings in accent, every number has a text label, no information carried by colour alone (skipped slices also say "skipped").
