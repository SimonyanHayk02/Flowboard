# Flowboard colors

A calm, light palette. One blue brand color is used only for actions and the current selection;
everything else is neutral gray, and status colors appear only as small dots, stripes and chips.

Chosen from established accessibility guidance (WCAG 2.2 contrast: 4.5:1 for normal text, 3:1 for large
text and UI parts), not from a web search. The ratios below were computed with the WCAG relative-luminance formula.

| Role | Hex | Used for |
|---|---|---|
| Background | `#F6F7F9` | page background |
| Surface | `#FFFFFF` | cards, header, dialogs |
| Text | `#1E293B` | main text |
| Secondary text | `#5B6475` | hints, meta, inactive tabs |
| Border | `#E2E5EA` | card and section borders (decorative) |
| Input border | `#C9CED6` | form fields |
| Brand / primary | `#2E63D6` (hover `#2553B8`) | buttons, logo, focus ring |
| Brand soft / text | `#EBF1FD` / `#1F4FB4` | active tab, hovered choices |
| Danger | `#B42318` on `#FEF1F0` | errors, overdue |
| Warning | amber text on amber tint | due soon, In progress |
| Success | green text on green tint | done, active users |

## Contrast check

```text
text         on surface      #1E293B / #FFFFFF  14.63:1  AA text
text         on bg           #1E293B / #F6F7F9  13.65:1  AA text
text2        on surface      #5B6475 / #FFFFFF   5.96:1  AA text
text2        on bg           #5B6475 / #F6F7F9   5.56:1  AA text
surface      on primary      #FFFFFF / #2E63D6   5.42:1  AA text
surface      on primaryHover #FFFFFF / #2553B8   6.98:1  AA text
primaryText  on primarySoft  #1F4FB4 / #EBF1FD   6.54:1  AA text
danger       on dangerSoft   #B42318 / #FEF1F0   5.97:1  AA text
warn         on warnSoft     #8A5A00 / #FFF6E0   5.51:1  AA text
ok           on okSoft       #1B7A4B / #EAF7EF   4.84:1  AA text
primary      on surface      #2E63D6 / #FFFFFF   5.42:1  AA text
border       on surface      #E2E5EA / #FFFFFF   1.26:1  decorative only
```

All text pairs pass WCAG AA. The card border is decorative only (cards are also separated by background and shadow).
