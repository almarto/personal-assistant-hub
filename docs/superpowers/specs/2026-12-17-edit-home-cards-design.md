# Edit the home cards

**Why:** the home page shows every app a user can open, always in the same order. Users want their own order and to put away the apps they don't use, without adding clutter to the page.

Mockup: [Home cards edit mode](https://claude.ai/artifact/EUf6fcZnax4hyqsPzqiz56) (private).

## Decided with the user

- It works like the iOS home screen: press and hold a card to start editing, drag to reorder, `−` to hide.
- Hidden cards sit at the end, only in edit mode, with `+` instead of `−`.
- On phones the cards are always compact (icon and title, no description), to avoid scrolling.

## Approaches

| Decision | Picked | Not picked |
|---|---|---|
| Where the layout is saved | In the database, per user: the same on every device, and correct on first paint | In the browser: no migration, but each device has its own layout |
| Dragging | In-house, with pointer events | A drag library: a new dependency for one list. Native HTML drag: does not work well with touch |

## Design

### Cards

- 600px wide or less: one column of compact cards, with the same size in and out of edit mode, so nothing moves under the finger.
- Wider screens keep today's cards with descriptions.

### Edit mode

- Starts by holding a card for 500ms, or with a quiet "Edit" button next to "Applications". The button becomes "Done". It is also the toggle for hidden cards, and the way in without touch.
- A hold that moves more than 10px is a scroll, not a hold. Holding must not open the link, its iOS preview or the context menu.
- After the hold, the same press can continue into a drag.
- While editing, a touch picks a card up after 200ms, so a quick swipe still scrolls the page. A mouse drags at once.
- Near the top or bottom of the screen, the page scrolls only once the finger moves towards that edge.
- Cards do not open their app while editing. They wiggle slightly, except with reduced motion.
- `−` is grey and `+` is the primary colour, each with a 44px touch area and a label naming the app. Hidden cards are faded, with a dashed outline, under a "Hidden" label.
- Showing a card puts it after the visible ones.
- Keyboard: arrow keys move the focused card, Escape ends editing. Moves are announced to screen readers.
- If every card is hidden, the page says so and points to "Edit".

### Saving

- One row per user: the ordered visible cards and the ordered hidden cards.
- Every change saves by itself, at the end of a drag. Saves run one at a time, so the last change wins. If one fails, the page returns to the last saved layout and shows a message.
- If the layout cannot be read, the cards open in the default order with a message, and cannot be edited: saving would replace the user's own order.
- The server accepts only known card ids, without repeats, and takes the user from the session.
- An app missing from the saved layout (a new one, or newly granted access) appears after the visible cards.
- Saved cards the user can no longer open are not shown, but keep their place in case access returns.

## Not included

- Changing access: a hidden app still opens from its address, and permissions stay the same.
- Folders, card sizes, or an admin-set layout.
- The redirect for users who only have the trip planner stays as it is.

## Testing

- **Unit:** merging the saved layout with the available cards, moving, hiding and showing, validation, and the save action.
- **Browser:** hold, drag, hide, show and reload, at phone and computer widths, in Spanish and English.
- **On the iPhone (user):** holding a card does not open the link preview, and holding then dragging does not scroll the page.
