// The simulated robot on the far side of the radio link.
// The dispatcher never changes robot state directly; it can only send a
// command and hope a reply comes back, just like over a real network.

import { BASE, SECTORS } from "./data.js";

export const MOVE_COST_PER_CELL = 1; // battery % per grid cell travelled
export const SCAN_COST = 5;          // battery % per scan

// On a lossy link, this many replies in a row are lost for each command
// before one finally gets through.
export const LOSSY_LOST_REPLIES = 2;

/**
 * Decides what the link does to one delivery attempt. Deterministic on
 * purpose, so every run of a scenario produces the same trace.
 *   "command-lost" - the command never reaches the robot
 *   "reply-lost"   - the robot gets the command, but its reply is lost
 *   "delivered"    - both directions work
 */
export function linkOutcome(robot, attemptNumber) {
  if (robot.link === "offline") return "command-lost";
  if (robot.link === "lossy" && attemptNumber <= LOSSY_LOST_REPLIES) return "reply-lost";
  return "delivered";
}

/**
 * The robot receives a command. If it has already run this idempotency key,
 * it does NOT run it again; it just returns the saved result. This is what
 * makes retries safe.
 */
export function receiveCommand(robot, call, key) {
  if (robot.completed.has(key)) {
    return { duplicate: true, result: robot.completed.get(key) };
  }
  const result = execute(robot, call);
  robot.completed.set(key, result);
  return { duplicate: false, result };
}

function execute(robot, call) {
  switch (call.tool) {
    case "move_to":
      return driveTo(robot, call.args.x, call.args.y);
    case "return_to_base":
      return driveTo(robot, BASE.x, BASE.y) + " (at HQ)";
    case "scan_area": {
      const box = SECTORS[call.args.sector];
      const cells = (box.maxX - box.minX + 1) * (box.maxY - box.minY + 1);
      robot.battery = Math.max(0, robot.battery - SCAN_COST);
      return `scanned ${cells} cells in sector ${call.args.sector}, battery ${robot.battery}%`;
    }
    case "report_status":
      return `at (${robot.x}, ${robot.y}), battery ${robot.battery}%, ${robot.status}`;
    default:
      return "unknown command ignored";
  }
}

// Robots drive along the grid, so distance is steps across plus steps down.
function driveTo(robot, x, y) {
  const distance = Math.abs(robot.x - x) + Math.abs(robot.y - y);
  robot.x = x;
  robot.y = y;
  robot.battery = Math.max(0, robot.battery - distance * MOVE_COST_PER_CELL);
  return `arrived at (${x}, ${y}) after ${distance} cells, battery ${robot.battery}%`;
}
