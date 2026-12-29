# Stage 5: Session experience

## Settlement checks

- Each transfer has a local paid checkbox on the host/device viewing results.
- Paid state is scoped by game id and never written to Firebase.
- Show paid/total progress and allow one-tap reset.

## Shared session pause

- Host may pause or resume only between hands.
- Pausing preserves seats, stacks, results, and game settings.
- No manual or automatic hand can start while paused.
- Blind timer pauses and resumes with the session unless it was already manually paused.
- Every phone displays the shared paused state.

## Turn notification

- Optional per-phone short tone, enabled by default.
- Existing vibration remains.
- Audio unlocks only after user interaction and failures are non-blocking.
- Personal menu toggles sound without changing table settings.

## Connection and save states

- Connecting: event stream is opening.
- Live: synchronized and online.
- Pending: latest optimistic write awaits Firebase confirmation.
- Saved: latest write confirmed.
- Reconnecting: Firebase offline; queued writes will send later.
- Rejected: local optimistic write was refused and rolls back.
- Older write confirmations never overwrite a newer Pending state.

## Tests

- Payment mark, unmark, reset, and game isolation.
- Pause/resume and blind-timer accounting.
- Start-hand and auto-deal rejection while paused.
- Sound preference and own-turn invocation.
- Connection lifecycle and pending-write ordering.
- No new Firebase paths or permissions.
