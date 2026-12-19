// The dispatcher: turns one accepted tool call into a command and drives it
// through a small state machine:
//
//   pending -> sent -> acked -> done
//                \--(timeout, retry)--> sent ...
//                \--(out of attempts)--> failed
//
// Every attempt reuses the same idempotency key, so if the robot already ran
// the command and only the ack was lost, the retry will not run it twice.

import { linkOutcome, receiveCommand } from "./robot.js";

/**
 * @param {object} job
 * @param {object} job.call        the validated tool call
 * @param {object} job.robot       the target robot
 * @param {string} job.key         idempotency key for this command
 * @param {number} job.maxRetries  retries allowed after the first attempt
 * @param {object} job.clock       shared simulated clock { now: ms }
 * @param {object} job.trace       Trace to log into
 * @param {number} job.step        step number for the trace
 */
export function dispatchCommand({ call, robot, key, maxRetries, clock, trace, step }) {
  const states = ["pending"];
  const maxAttempts = 1 + maxRetries;
  let robotRanIt = false;

  trace.add(step, "dispatch",
    `Queued for ${robot.name} with key "${key}". Up to ${maxAttempts} attempt(s), ${robot.timeoutMs} ms timeout each.`,
    "info", clock.now);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    states.push("sent");
    trace.add(step, "dispatch", `Attempt ${attempt}/${maxAttempts}: command sent.`, "info", clock.now);

    const outcome = linkOutcome(robot, attempt);

    if (outcome === "command-lost") {
      clock.now += robot.timeoutMs;
      trace.add(step, "link", `No reply within ${robot.timeoutMs} ms. The command never reached ${robot.name}.`, "warn", clock.now);
      continue;
    }

    // The command reached the robot. (In real life the harness can't see this
    // line; the simulator shows it so you can tell the two failure modes apart.)
    const reply = receiveCommand(robot, call, key);
    robotRanIt = true;
    if (reply.duplicate) {
      trace.add(step, "robot", `${robot.name} already ran key "${key}", so it skips it and re-sends the saved result.`, "info", clock.now);
    } else {
      trace.add(step, "robot", `${robot.name} ran the command: ${reply.result}.`, "info", clock.now);
    }

    if (outcome === "reply-lost") {
      clock.now += robot.timeoutMs;
      trace.add(step, "link", `No ack within ${robot.timeoutMs} ms. The reply was lost on the way back.`, "warn", clock.now);
      continue;
    }

    clock.now += robot.latencyMs;
    states.push("acked");
    trace.add(step, "dispatch", `Ack received after ${robot.latencyMs} ms.`, "ok", clock.now);
    states.push("done");
    return { ok: true, result: reply.result, states };
  }

  states.push("failed");
  if (robotRanIt) {
    return {
      ok: false, states, code: "no-ack",
      reason: `${robot.name} ran ${call.tool}, but no ack came back in ${maxAttempts} attempt(s), so the harness cannot confirm it.`,
    };
  }
  return {
    ok: false, states, code: "no-reply",
    reason: `${robot.name} did not answer in ${maxAttempts} attempt(s).`,
  };
}
