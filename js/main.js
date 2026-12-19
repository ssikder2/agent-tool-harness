// UI wiring: reads the controls, runs the Mission, and renders the map,
// fleet table, tool-call list and trace. No logic about validation or
// dispatch lives here; it only displays what the other modules produce.

import { SCENARIOS, LINK_MODES, GRID_WIDTH, GRID_HEIGHT, BASE, SECTORS, createFleet, sectorAt } from "./data.js";
import { formatCall } from "./tools.js";
import { explainRootCause } from "./trace.js";
import { Mission } from "./mission.js";

const DEFAULT_RETRIES = 1;

// Settings survive a reset; the mission itself is rebuilt from scratch.
const settings = {
  scenarioId: SCENARIOS[0].id,
  maxRetries: DEFAULT_RETRIES,
  links: Object.fromEntries(createFleet().map((robot) => [robot.id, robot.link])),
};
let mission = null;

const $ = (id) => document.getElementById(id);

/** Small helper to create an element with an optional class and text. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function startMission() {
  const scenario = SCENARIOS.find((s) => s.id === settings.scenarioId);
  mission = new Mission(scenario, settings);
  render();
}

// ---------- Rendering ----------

function render() {
  $("instruction").textContent = `"${mission.scenario.instruction}"`;
  $("step-btn").disabled = mission.finished;
  $("run-btn").disabled = mission.finished;
  renderSummary();
  renderCalls();
  renderMap();
  renderFleet();
  renderTrace();
}

function renderSummary() {
  const counts = mission.summary();
  const total = mission.scenario.calls.length;
  $("summary").textContent =
    `${mission.results.length}/${total} calls handled · ${counts.done} done · ` +
    `${counts.rejected} rejected · ${counts.failed} failed · clock ${mission.clock.now} ms`;
}

function renderCalls() {
  const list = $("calls");
  list.replaceChildren();
  mission.scenario.calls.forEach((call, index) => {
    const result = mission.results[index];
    const status = result ? result.status : index === mission.results.length ? "next" : "queued";
    const item = el("li", `call call-${status}`);
    item.append(el("code", "call-text", formatCall(call)), el("span", `badge badge-${status}`, status));
    if (result && result.states.length) {
      item.append(el("div", "call-states", describeStates(result.states)));
    }
    list.append(item);
  });
}

/** Collapses repeated states: ["pending","sent","sent","acked"] -> "pending → sent ×2 → acked" */
function describeStates(states) {
  const parts = [];
  for (const state of states) {
    const last = parts[parts.length - 1];
    if (last && last.state === state) last.count += 1;
    else parts.push({ state, count: 1 });
  }
  return parts.map((p) => (p.count > 1 ? `${p.state} ×${p.count}` : p.state)).join(" → ");
}

function renderMap() {
  const map = $("map");
  map.replaceChildren();
  map.style.gridTemplateColumns = `repeat(${GRID_WIDTH}, minmax(0, 1fr))`;
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const sector = sectorAt(x, y);
      const cell = el("div", `cell sector-${sector}`);
      // Label each sector in its top-left cell.
      if (SECTORS[sector].minX === x && SECTORS[sector].minY === y) cell.append(el("span", "sector-label", sector));
      if (x === BASE.x && y === BASE.y) cell.append(el("span", "hq", "HQ"));
      for (const robot of mission.fleet.filter((r) => r.x === x && r.y === y)) {
        const marker = el("span", `robot robot-${robot.status} link-${robot.link}`, robot.name[0]);
        marker.title = `${robot.name} (${robot.id}) at (${x}, ${y})`;
        cell.append(marker);
      }
      map.append(cell);
    }
  }
}

function renderFleet() {
  const body = $("fleet-body");
  body.replaceChildren();
  for (const robot of mission.fleet) {
    const row = el("tr");
    const nameCell = el("td");
    nameCell.append(el("strong", null, robot.name), el("div", "muted", robot.id));
    const batteryClass = robot.battery < 20 ? "battery low" : "battery";
    const linkCell = el("td");
    const select = el("select");
    select.dataset.robotId = robot.id;
    select.setAttribute("aria-label", `Link mode for ${robot.name}`);
    for (const [value, label] of Object.entries(LINK_MODES)) {
      const option = el("option", null, label);
      option.value = value;
      option.selected = value === robot.link;
      select.append(option);
    }
    linkCell.append(select);
    row.append(
      nameCell,
      el("td", null, `(${robot.x}, ${robot.y}) ${sectorAt(robot.x, robot.y)}`),
      el("td", batteryClass, `${robot.battery}%`),
      el("td", `status-${robot.status}`, robot.status),
      linkCell
    );
    body.append(row);
  }
}

function renderTrace() {
  const failure = mission.trace.firstFailure();
  const rootCause = $("root-cause");
  rootCause.replaceChildren();
  if (failure) {
    rootCause.className = "root-cause has-failure";
    rootCause.append(
      el("strong", null, `First failure: step ${failure.step}. `),
      el("span", null, explainRootCause(failure.code))
    );
  } else {
    rootCause.className = "root-cause";
    rootCause.textContent = mission.finished
      ? "Mission complete with no failures."
      : "No failures so far. Press Step to run the next tool call.";
  }

  const container = $("trace");
  container.replaceChildren();
  for (const group of mission.trace.groupedBySteps()) {
    const isFailing = failure && failure.step === group.step;
    const section = el("section", isFailing ? "trace-step first-failure" : "trace-step");
    section.append(el("h3", null, group.step === 0 ? "Instruction" : `Step ${group.step}`));
    const list = el("ol", "trace-lines");
    for (const entry of group.entries) {
      const line = el("li", `trace-line level-${entry.level}${entry === failure ? " failing-line" : ""}`);
      line.append(el("span", "time", `${entry.time} ms`), el("span", "kind", entry.kind), el("span", "text", entry.text));
      list.append(line);
    }
    section.append(list);
    container.append(section);
  }
}

// ---------- Controls ----------

function setUpControls() {
  const scenarioSelect = $("scenario-select");
  for (const scenario of SCENARIOS) {
    const option = el("option", null, scenario.title);
    option.value = scenario.id;
    scenarioSelect.append(option);
  }
  scenarioSelect.addEventListener("change", () => {
    settings.scenarioId = scenarioSelect.value;
    startMission();
  });

  const retriesSelect = $("retries-select");
  for (let retries = 0; retries <= 3; retries++) {
    const option = el("option", null, String(retries));
    option.value = String(retries);
    option.selected = retries === DEFAULT_RETRIES;
    retriesSelect.append(option);
  }
  retriesSelect.addEventListener("change", () => {
    settings.maxRetries = Number(retriesSelect.value);
    startMission();
  });

  // One listener for all link selects, since the table is re-rendered often.
  $("fleet-body").addEventListener("change", (event) => {
    const robotId = event.target.dataset.robotId;
    if (!robotId) return;
    settings.links[robotId] = event.target.value;
    startMission();
  });

  $("step-btn").addEventListener("click", () => { mission.runNextStep(); render(); });
  $("run-btn").addEventListener("click", () => { mission.runToEnd(); render(); });
  $("reset-btn").addEventListener("click", startMission);
}

setUpControls();
startMission();
