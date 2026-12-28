# Firebase V3 deployment safety

`database.rules.current.json` is copied from the project's shared V2 source at `shared/personal/Poker/v2/firebase-rules.v2.json`. `database.rules.merged.json` preserves that complete V2 ruleset and adds only the isolated `rules.v3` subtree from `database.rules.v3.json`.

The repository's `firebase.v3.json` points to the merged file and is intentionally not bound to a default Firebase project.

Before deployment:

1. Confirm the Firebase Console's currently published rules still match `database.rules.current.json`. If they differ, export them again and repeat the merge.
2. Exercise create, join, watch, action, private-card, host-transfer, cleanup, point-sharing, and Rail Mode allow/deny cases in the Rules Playground or Emulator Suite.
3. Deploy `database.rules.merged.json` only after those checks pass and the user explicitly approves the production rules replacement.
4. Immediately verify that an existing V2 table still opens and that a new V3 table can be created and joined.

A production rules deployment replaces the entire Realtime Database ruleset. Never deploy `database.rules.v3.json` by itself.