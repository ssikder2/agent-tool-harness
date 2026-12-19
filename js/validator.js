// The validator: the gate every agent tool call must pass before anything is
// sent to a robot. It checks the call against its schema first, then against
// the live fleet state. A rejection comes back with a short `code` (used by
// the trace viewer) and a plain-English `reason` the agent can read and act on.

import { TOOL_SCHEMAS } from "./tools.js";
import { GRID_WIDTH, GRID_HEIGHT, isOnMap, sectorAt } from "./data.js";

// Below this battery level a robot may only return to base or report status.
export const MIN_BATTERY = 20;

export function validateCall(call, fleet) {
  // 1. Is it a tool we know?
  const schema = TOOL_SCHEMAS[call.tool];
  if (!schema) {
    return reject("bad-args", `Unknown tool "${call.tool}". Available: ${Object.keys(TOOL_SCHEMAS).join(", ")}.`);
  }

  // 2. Do the arguments match the schema?
  const argumentProblem = checkArguments(call.args, schema.params);
  if (argumentProblem) return reject("bad-args", argumentProblem);

  // 3. Does the robot exist?
  const robot = fleet.find((r) => r.id === call.args.robot_id);
  if (!robot) {
    const knownIds = fleet.map((r) => r.id).join(", ");
    return reject("unknown-robot", `No robot with id "${call.args.robot_id}". Known ids: ${knownIds}.`);
  }

  // 4. Is the waypoint on the map?
  if (call.tool === "move_to" && !isOnMap(call.args.x, call.args.y)) {
    return reject(
      "off-map",
      `Waypoint (${call.args.x}, ${call.args.y}) is off the map. x must be 0-${GRID_WIDTH - 1} and y 0-${GRID_HEIGHT - 1}.`
    );
  }

  // 5. Fleet-state rules.
  if (schema.needsIdle && robot.status === "busy") {
    return reject("busy", `${robot.name} (${robot.id}) is busy with another task.`);
  }
  if (schema.needsBattery && robot.battery < MIN_BATTERY) {
    return reject(
      "low-battery",
      `${robot.name} is at ${robot.battery}% battery (minimum ${MIN_BATTERY}%). Only return_to_base or report_status are allowed.`
    );
  }
  if (call.tool === "scan_area") {
    const currentSector = sectorAt(robot.x, robot.y);
    if (currentSector !== call.args.sector) {
      return reject(
        "wrong-sector",
        `${robot.name} is in sector ${currentSector}, not sector ${call.args.sector}. Move it there first.`
      );
    }
  }

  return { ok: true, robot };
}

/** Returns a description of the first argument problem, or null if all is well. */
function checkArguments(args, params) {
  for (const [name, rule] of Object.entries(params)) {
    if (!(name in args)) return `Missing argument "${name}".`;
    const value = args[name];
    if (rule.type === "integer" && !Number.isInteger(value)) {
      return `Argument "${name}" must be an integer, got ${JSON.stringify(value)} (${typeof value}).`;
    }
    if (rule.type === "string" && typeof value !== "string") {
      return `Argument "${name}" must be a string, got ${JSON.stringify(value)}.`;
    }
    if (rule.allowed && !rule.allowed.includes(value)) {
      return `Argument "${name}" must be one of ${rule.allowed.join(", ")}, got ${JSON.stringify(value)}.`;
    }
  }
  for (const name of Object.keys(args)) {
    if (!(name in params)) return `Unexpected argument "${name}".`;
  }
  return null;
}

function reject(code, reason) {
  return { ok: false, code, reason };
}
