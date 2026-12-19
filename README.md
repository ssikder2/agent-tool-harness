# Fleet Command Harness

A small browser playground for the **harness layer** that sits between an AI agent and a fleet of simulated ground robots. You pick an operator instruction, step through the tool calls the agent produced for it, and watch each call get **validated**, **dispatched** to a robot, **retried** if it times out, and **logged** to a trace you can read to find out why a mission failed.

Live: https://ssikder2.github.io/agent-tool-harness/

*Inspired by problems in natural-language robot fleet command. This is an independent learning project. It is not affiliated with any company, and all robots, names and data are made up.*

## What you can do

- Pick one of four operator instructions. Each one comes with a pre-recorded sequence of agent tool calls:
  1. **Survey sector C**: a clean run.
  2. **Check on the scout**: the agent makes up a robot ID (`rover-7`) and then tasks a busy robot.
  3. **Patrol the north edge**: the agent picks a waypoint off the map, then retries with a string where an integer belongs, then tasks a low-battery robot.
  4. **Kestrel scans sector B**: the agent picks a robot whose radio drops replies.
- Press **Step** to run one call, or **Run all**.
- Change the **retry count** (0-3) or any robot's **link** (healthy / drops replies / offline) and see how the trace changes. For example, in scenario 4 set retries to 2 and the mission succeeds, with the idempotency key stopping the robot from running the same command twice.
- Read the **trace**: every step is listed with simulated timestamps, the first failing step is outlined in red, and a one-line root cause sits at the top.

## How it works

```
 operator instruction
        │
        ▼
 agent tool call ──► validator ──(rejected)──► error message back to the agent
                        │
                    (accepted)
                        ▼
                    dispatcher ── pending → sent → acked → done
                        │            ▲   │
                        │            └───┘ timeout → retry with the SAME idempotency key
                        │                 └──────────► failed (out of attempts)
                        ▼
                  simulated robot (runs each key at most once)
                        │
                        ▼
                      trace ──► first failure + root-cause explanation
```

| File | Role |
| --- | --- |
| `js/data.js` | Map (10×6 grid, sectors A-D, HQ), fleet of 5 robots, 4 scenarios. |
| `js/tools.js` | Tool schemas for `move_to`, `scan_area`, `return_to_base`, `report_status`. |
| `js/validator.js` | Checks a call against its schema (types, allowed values, missing or extra args), then against live fleet state: unknown robot, off-map waypoint, busy robot, battery below 20%, robot not in the sector it should scan. |
| `js/robot.js` | The simulated robot and its link. The link is deterministic: *offline* loses every command; *drops replies* loses the first two replies for each command. The robot remembers which idempotency keys it has already run. |
| `js/dispatcher.js` | The command state machine with per-robot timeouts and a fixed retry budget. It tells apart "the robot never got it" (`no-reply`) and "the robot did it but we never heard back" (`no-ack`). |
| `js/trace.js` | Append-only trace, grouping by step, first-failure lookup and root-cause text. |
| `js/mission.js` | Runs one scenario step by step: call → validate → dispatch → result. |
| `js/main.js` | UI only: renders the map, the fleet table, the call list and the trace. |

Battery use is simple arithmetic: 1% per grid cell driven (steps across plus steps down) and 5% per scan.

## Running it

No build step and no dependencies. It works fully offline.

- **Easiest:** open the live link above.
- **Locally:** the code uses ES modules, and most browsers block those when you double-click a file (`file://`). From this folder, run any static server, for example `python3 -m http.server`, then open http://localhost:8000.

## Design decisions and tradeoffs

- **Validate before dispatch, and explain rejections.** A rejected call costs nothing on the fleet, and its reason ("Known ids: bot-01 …") is written so an agent could correct itself on the next turn.
- **Idempotency keys over "retry and hope".** Retries are only safe if a duplicate delivery is harmless. Each command keeps one key (`scenario-step`) across all attempts, and the robot replays its saved result instead of moving again.
- **Separate `no-reply` from `no-ack`.** They need different fixes: an offline robot needs a different robot, while a lossy link needs more retries. The trace shows a robot-side line (which a real harness could not see) so the difference is visible.
- **Deterministic simulation.** There's no randomness, so the same settings always give the same trace. That makes failures easy to reproduce, but it means it doesn't model real network jitter.
- **Scripted agent.** The tool calls are pre-recorded instead of coming from a live model. That keeps the project offline and lets it focus on the harness, but the agent does not react to error messages.
- **Validator reads live telemetry.** The fleet state is treated as ground truth. A real system would need to plan for stale or missing telemetry.

## What I'd do next

- Let the scripted agent recover: on a rejection, pick the next candidate call (for example, a different idle robot).
- Add a "replay from trace" mode that compares two runs side by side.
- Allow concurrent commands across robots, with a small event queue instead of one call at a time.
- Export the trace as JSON so it could be checked in tests.
- Add unit tests for the validator and dispatcher that run in the browser without a framework.

## Credits

Built by Shams Sikder with **Claude Code**. This project was AI-assisted: Claude Code wrote the code from a design brief.
