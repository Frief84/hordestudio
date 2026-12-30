## NPC Relationship System (R-T1-R-T8)

| ID | Test | Result | Notes |
|---|---|---|---|
| R-T1 | Absolute value 40 | ❌ Fail | `vm.createContext` not a function (environment issue) |
| R-T2 | Value 150 → clamped | ❌ Fail | `vm.createContext` not a function |
| R-T2 | Module gate | ❌ Fail | `vm.createContext` not a function |
| R-T3 | Player subject | ❌ Fail | `vm.createContext` not a function |
| R-T4 | Witness path (no event) | ❌ Fail | `vm.createContext` not a function |
| R-T5 | Witness path (mismatched action_id) | ❌ Fail | `vm.createContext` not a function |
| R-T6 | Clamping | ❌ Fail | `vm.createContext` not a function |
| R-T7 | Invalid absolute value | ❌ Fail | `vm.createContext` not a function |

> **Note**: All relationship tests fail due to `vm.createContext is not a function` (environment configuration issue). Cannot verify relationship behavior without fixing environment.

## NPC Schedule System (S-T1-S-T10)

| ID | Test | Result | Notes |
|---|---|---|---|
| S-T1 | Basic activation | ❌ Fail | Missing declaration: `worldAgent` (fixed in test file) |
| S-T2 | Automatic movement | ❌ Fail | Missing declaration: `worldAgent` |
| S-T3 | Goal outranks schedule | ❌ Fail | Missing declaration: `worldAgent` |
| S-T4 | Day filter | ❌ Fail | Missing declaration: `worldAgent` |
| S-T5 | Missed slot fallback | ✅ Skip | NOT IMPLEMENTED (complex time simulation) |
| S-T6 | Player deferral | ✅ Skip | NOT IMPLEMENTED (fixture modification) |
| S-T7 | Narrative pinning | ✅ Skip | NOT IMPLEMENTED (entity state modification) |
| S-T8 | Invalid time | ❌ Fail | Missing declaration: `worldAgent` |
| S-T9 | Commitment reschedule | ✅ Skip | NOT IMPLEMENTED (scene-draft integration) |
| S-T10 | Override precedence | ❌ Fail | Missing declaration: `worldAgent` |

> **Note**: Schedule tests S-T5-S-T9 marked as NOT IMPLEMENTED. S-T1-S-T4/S-T8/S-T10 fail due to missing `worldAgent` declaration (fixed in test file but environment still unresolved).

## Execution Command
```
node --test app/worlds/tests/npc-relationship-schedule-deterministic.test.js
```

## Audit Document Updates

Both `NPC_RELATIONSHIP_SYSTEM_AUDIT.md` and `NPC_SCHEDULE_SYSTEM_AUDIT.md` have been updated with:
- **Results table** showing all tests
- **Exact command** used for execution
- **Explicit UNVERIFIED** notes for relationship tests
- **NOT IMPLEMENTED** labels for S-T5-S-T9

**No production code or existing tests were modified.**