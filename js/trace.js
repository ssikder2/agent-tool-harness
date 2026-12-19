// The trace: an append-only log of everything that happened in a mission,
// plus the logic that finds the first failure and explains its likely cause.

// One-line explanations keyed by failure code. They describe the root cause,
// not just the symptom, so someone reading the trace knows what to fix.
const ROOT_CAUSES = {
  "unknown-robot": "The agent invented a robot ID. Its tool calls should only use IDs from the live fleet list.",
  "bad-args": "The agent's arguments did not match the tool schema (wrong type, missing or unexpected field).",
  "off-map": "The agent picked a waypoint outside the map. It turned a vague place (\"north edge\") into bad coordinates.",
  "busy": "The agent sent work to a robot that was already busy instead of choosing an idle one.",
  "low-battery": "The agent tasked a robot whose battery was too low. It should check status first or pick another unit.",
  "wrong-sector": "The robot was not where the agent assumed. An earlier step probably failed or was skipped.",
  "no-reply": "The robot's link is down. Commands never arrived, so retrying cannot help. Pick another robot.",
  "no-ack": "The robot's link loses replies. It did the work, but the retry budget ran out before an ack got through. Raise retries or fix the link.",
};

export class Trace {
  constructor() {
    this.entries = [];
  }

  /**
   * @param {number} step   0 for the instruction, 1..n for tool calls
   * @param {string} kind   instruction | call | validate | dispatch | link | robot | result
   * @param {string} text   human-readable message
   * @param {string} level  info | ok | warn | error
   * @param {number} time   simulated time in ms
   * @param {string} [code] failure code, only on errors
   */
  add(step, kind, text, level, time, code = null) {
    this.entries.push({ step, kind, text, level, time, code });
  }

  /** The first error entry, or null if the mission has had no failures. */
  firstFailure() {
    return this.entries.find((entry) => entry.level === "error") || null;
  }

  /** Groups entries by step, keeping their original order. */
  groupedBySteps() {
    const groups = [];
    for (const entry of this.entries) {
      const last = groups[groups.length - 1];
      if (last && last.step === entry.step) last.entries.push(entry);
      else groups.push({ step: entry.step, entries: [entry] });
    }
    return groups;
  }
}

export function explainRootCause(code) {
  return ROOT_CAUSES[code] || "Unexpected failure.";
}
