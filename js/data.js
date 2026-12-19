// Sample data for the playground: the map, the fleet and four scripted missions.
// Everything here is made up.

export const GRID_WIDTH = 10;
export const GRID_HEIGHT = 6;
export const BASE = { x: 0, y: 5 };

// Sectors are rectangles of grid cells. Bounds are inclusive.
export const SECTORS = {
  A: { minX: 0, maxX: 4, minY: 0, maxY: 2 },
  B: { minX: 5, maxX: 9, minY: 0, maxY: 2 },
  C: { minX: 5, maxX: 9, minY: 3, maxY: 5 },
  D: { minX: 0, maxX: 4, minY: 3, maxY: 5 },
};

/** Returns the sector name ("A".."D") for a cell, or null if it is off the map. */
export function sectorAt(x, y) {
  for (const [name, box] of Object.entries(SECTORS)) {
    if (x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY) return name;
  }
  return null;
}

export function isOnMap(x, y) {
  return x >= 0 && x < GRID_WIDTH && y >= 0 && y < GRID_HEIGHT;
}

// How a robot's radio link behaves. The visitor can change this per robot.
export const LINK_MODES = {
  healthy: "Healthy",
  lossy: "Drops replies",
  offline: "Offline",
};

/**
 * Builds a fresh copy of the fleet. Called on every mission reset so that
 * runs never leak state into each other.
 * `completed` is the robot's memory of idempotency keys it has already run.
 */
export function createFleet() {
  const robots = [
    { id: "bot-01", name: "Atlas",   x: 1, y: 4, battery: 82, status: "busy", link: "healthy", latencyMs: 120, timeoutMs: 600 },
    { id: "bot-02", name: "Badger",  x: 2, y: 3, battery: 91, status: "idle", link: "healthy", latencyMs: 90,  timeoutMs: 500 },
    { id: "bot-03", name: "Cricket", x: 3, y: 5, battery: 76, status: "idle", link: "healthy", latencyMs: 150, timeoutMs: 700 },
    { id: "bot-04", name: "Kestrel", x: 2, y: 1, battery: 68, status: "idle", link: "lossy",   latencyMs: 200, timeoutMs: 800 },
    { id: "bot-05", name: "Moth",    x: 6, y: 4, battery: 14, status: "idle", link: "healthy", latencyMs: 110, timeoutMs: 600 },
  ];
  return robots.map((robot) => ({ ...robot, completed: new Map() }));
}

// Each scenario is an operator instruction plus the tool calls an agent
// produced for it. Only the first one is clean; the others hide a mistake.
export const SCENARIOS = [
  {
    id: "survey-c",
    title: "Survey sector C (clean run)",
    instruction: "Send two units to survey sector C and bring the low-battery one home.",
    calls: [
      { tool: "move_to", args: { robot_id: "bot-02", x: 6, y: 3 } },
      { tool: "scan_area", args: { robot_id: "bot-02", sector: "C" } },
      { tool: "move_to", args: { robot_id: "bot-03", x: 7, y: 5 } },
      { tool: "scan_area", args: { robot_id: "bot-03", sector: "C" } },
      { tool: "return_to_base", args: { robot_id: "bot-05" } },
    ],
  },
  {
    id: "ghost-unit",
    title: "Check on the scout (made-up robot ID)",
    instruction: "Check on the scout near the depot, then send Atlas to the north-west corner.",
    calls: [
      { tool: "report_status", args: { robot_id: "rover-7" } },
      { tool: "report_status", args: { robot_id: "bot-02" } },
      { tool: "move_to", args: { robot_id: "bot-01", x: 0, y: 0 } },
    ],
  },
  {
    id: "north-edge",
    title: "Patrol the north edge (waypoint off the map)",
    instruction: "Patrol the north edge of sector A with Cricket, and have Moth sweep sector C.",
    calls: [
      { tool: "move_to", args: { robot_id: "bot-03", x: 4, y: -1 } },
      { tool: "move_to", args: { robot_id: "bot-03", x: "4", y: 0 } },
      { tool: "move_to", args: { robot_id: "bot-03", x: 4, y: 0 } },
      { tool: "scan_area", args: { robot_id: "bot-05", sector: "C" } },
    ],
  },
  {
    id: "flaky-link",
    title: "Kestrel scans sector B (robot drops messages)",
    instruction: "Have Kestrel scan sector B and report back.",
    calls: [
      { tool: "move_to", args: { robot_id: "bot-04", x: 6, y: 1 } },
      { tool: "scan_area", args: { robot_id: "bot-04", sector: "B" } },
      { tool: "report_status", args: { robot_id: "bot-04" } },
    ],
  },
];
