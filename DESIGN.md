# Meritloom · Design system

## A working copy

Use the visual language of an editor reviewing a manuscript. A double thread forms an M in the wordmark and reappears beside source-backed suggestions. Let the paper carry the strongest contrast. Reserve emerald for actions and accepted changes. Keep decorative marks outside exported documents.

| Role | Value | Use |
|---|---|---|
| Canvas | #F8F9F6 | Workspace |
| Paper | #FFFFFF | Documents and dialogs |
| Ink | #142D32 | Headlines, body and primary navigation |
| Secondary | #526568 | Labels and descriptions |
| Action | #087457 | White text on buttons, focus outlines on paper |
| Hover | #065740 | Primary hover and pressed state |
| Boundary | #708184 | Input edges |
| Review | #87500A | Pending changes with clock icon |
| Error | #AC2838 | Inline explanation and warning icon |

Use Georgia for editorial headlines at 40/46 on mobile and 64/68 on desktop. Use Arial or system sans for controls and body at 16/24, labels at 14/20 and section headings at 22/28. Prefer sentence case. Limit prose to 65 characters per line. Use 4, 8, 12, 16, 24, 32, 48 and 64px spacing, 10px control corners and 16px dialog corners. Use 20px line icons and minimum 44px interactive targets.

## Layout sketches

    Desktop, 1200px content width
    [Wordmark        Document name · Saved            Export]
    [Sections 216] 24 [Paper preview 648] 24 [Review 288]

    Mobile, 320px viewport with 16px gutters
    [Menu 44] [Title 180] [More 44]  + two 10px gaps
    [Edit 96] [Preview 96] [Review 96]
    [Active view 288, full-width fields]

Below 1024px use one editor view at a time. At intermediate desktop widths shrink paper to fit. Offer zoom with local scrolling and a reflowable text view. Keep the selected section and scroll position when changing views. Stack landing page copy and document example on narrow screens. Wrap long names and URLs. Preserve the full document title in its editable field.

## Interaction checks

- Tab from skip link through navigation, main heading actions, content and footer in reading order. Use native buttons and links. Give each field a persistent label. Show a 3px action outline with a 3px white offset.
- Arrow keys move between tabs, Home and End reach boundaries. Keep hidden panels out of tab order. Pair drag handles with move up and down actions and announce the new position.
- A dialog moves focus inside, contains Tab and restores focus on close. Escape and backdrop clicks dismiss it. Confirm unsaved edits before dismissal. Clicking inside keeps it open.
- Use a 160ms opacity and 4px translation transition. Disable movement and shimmer with reduced motion. Skeletons reserve final dimensions and expose a single loading status.
- Show empty states with a specific first action. Keep submitted text on failure, link errors to fields and offer retry. Announce saving, saved and failed states without stealing focus. Pair every change color with a label or icon. Keep disabled actions legible and explain unavailable actions.
