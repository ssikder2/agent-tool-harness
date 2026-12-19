// Tool schemas: the contract between the agent and the harness.
// Each parameter has a type, and optionally a fixed list of allowed values.
// `needsIdle` and `needsBattery` are fleet-state rules checked by the validator.

export const TOOL_SCHEMAS = {
  move_to: {
    description: "Drive a robot to a grid cell.",
    params: {
      robot_id: { type: "string" },
      x: { type: "integer" },
      y: { type: "integer" },
    },
    needsIdle: true,
    needsBattery: true,
  },
  scan_area: {
    description: "Scan the sector the robot is standing in.",
    params: {
      robot_id: { type: "string" },
      sector: { type: "string", allowed: ["A", "B", "C", "D"] },
    },
    needsIdle: true,
    needsBattery: true,
  },
  return_to_base: {
    description: "Send a robot back to HQ to charge. Allowed on low battery.",
    params: { robot_id: { type: "string" } },
    needsIdle: true,
    needsBattery: false,
  },
  report_status: {
    description: "Ask a robot for its position, battery and status.",
    params: { robot_id: { type: "string" } },
    needsIdle: false,
    needsBattery: false,
  },
};

/** Formats a call the way an agent framework might log it: move_to(robot_id="bot-02", x=6, y=3) */
export function formatCall(call) {
  const args = Object.entries(call.args)
    .map(([name, value]) => `${name}=${JSON.stringify(value)}`)
    .join(", ");
  return `${call.tool}(${args})`;
}
