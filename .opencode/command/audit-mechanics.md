---
description: Run a raw-data mechanics audit for a kit/mechanic with self-generated logs and edge cases
---

Load the `mechanics-verification` skill and follow
`.opencode/plans/self-verification-protocol.md` exactly.

Target: `$ARGUMENTS`

Required output before any code change:
1. raw fields and expected table;
2. generated event log for the base case and each applicable matrix row;
3. every discrepancy with event ids;
4. root cause;
5. fix + regression that fails on old code;
6. targeted and full verification results;
7. findings update.

Do not ask for a user log. Do not report done from a single scenario.
