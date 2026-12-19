// A Mission ties everything together: one scenario, a fresh fleet, a clock
// and a trace. Each call to runNextStep() handles one agent tool call:
//
//   tool call -> validate -> (rejected) -> error back to the agent
//                         -> (accepted) -> dispatch -> result back to the agent

import { createFleet } from "./data.js";
import { formatCall } from "./tools.js";
import { validateCall } from "./validator.js";
import { dispatchCommand } from "./dispatcher.js";
import { Trace } from "./trace.js";

// Simulated time the agent spends between tool calls.
const AGENT_THINK_MS = 40;

export class Mission {
  /**
   * @param {object} scenario  one entry from SCENARIOS
   * @param {object} settings  { maxRetries, links: { robotId: linkMode } }
   */
  constructor(scenario, settings) {
    this.scenario = scenario;
    this.maxRetries = settings.maxRetries;
    this.fleet = createFleet();
    for (const robot of this.fleet) robot.link = settings.links[robot.id];
    this.clock = { now: 0 };
    this.trace = new Trace();
    this.results = []; // one entry per finished tool call
    this.trace.add(0, "instruction", `Operator: "${scenario.instruction}"`, "info", 0);
  }

  get finished() {
    return this.results.length >= this.scenario.calls.length;
  }

  runNextStep() {
    if (this.finished) return;
    const index = this.results.length;
    const step = index + 1;
    const call = this.scenario.calls[index];
    const { trace, clock } = this;

    clock.now += AGENT_THINK_MS;
    trace.add(step, "call", `Agent calls ${formatCall(call)}`, "info", clock.now);

    const check = validateCall(call, this.fleet);
    if (!check.ok) {
      trace.add(step, "validate", `Rejected: ${check.reason}`, "error", clock.now, check.code);
      trace.add(step, "result", "Error returned to the agent, nothing sent to the fleet.", "info", clock.now);
      this.results.push({ status: "rejected", states: [], reason: check.reason });
      return;
    }
    trace.add(step, "validate", "Passed schema and fleet checks.", "ok", clock.now);

    const outcome = dispatchCommand({
      call,
      robot: check.robot,
      key: `${this.scenario.id}-${step}`,
      maxRetries: this.maxRetries,
      clock,
      trace,
      step,
    });

    if (outcome.ok) {
      trace.add(step, "result", `Result returned to the agent: ${outcome.result}.`, "ok", clock.now);
      this.results.push({ status: "done", states: outcome.states });
    } else {
      trace.add(step, "result", `Failed: ${outcome.reason}`, "error", clock.now, outcome.code);
      this.results.push({ status: "failed", states: outcome.states, reason: outcome.reason });
    }
  }

  runToEnd() {
    while (!this.finished) this.runNextStep();
  }

  /** Counts of each result status, for the summary line. */
  summary() {
    const counts = { done: 0, rejected: 0, failed: 0 };
    for (const result of this.results) counts[result.status] += 1;
    return counts;
  }
}
