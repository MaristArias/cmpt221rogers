const LABELS = { clear: "Clear", cloudy: "Cloudy", rain: "Rain", storm: "Storm", snow: "Snow" };
const ICONS = { clear: "☀", cloudy: "☁", rain: "☂", storm: "⚡", snow: "❄" };
const SORTERS = {
  name: (a, b) => a.name.localeCompare(b.name),
  "temp-desc": (a, b) => b.temperatureC - a.temperatureC,
  "temp-asc": (a, b) => a.temperatureC - b.temperatureC,
  "precip-desc": (a, b) => b.precipitationMm - a.precipitationMm,
  "wind-desc": (a, b) => b.windKph - a.windKph
};
const ITEM_FIELDS = {
  id: "string", name: "string", region: "string", condition: "string", observedAt: "string",
  temperatureC: "number", feelsLikeC: "number", humidity: "number", windKph: "number", precipitationMm: "number"
};

const state = { data: [], meta: null, saved: [], known: new Map(), controller: null, searchTimer: null };
const $ = (id) => document.getElementById(id);

function el(tag, { data, ...props } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  Object.assign(node.dataset, data);
  node.append(...children);
  return node;
}

function isValidResponse(body) {
  if (!body || !Array.isArray(body.data) || !body.meta || typeof body.meta !== "object") return false;
  if (body.meta.updatedAt !== null && typeof body.meta.updatedAt !== "string") return false;
  return body.data.every((item) =>
    Object.entries(ITEM_FIELDS).every(([key, type]) => typeof item?.[key] === type) && item.condition in LABELS
  );
}

async function fetchConditions(filters, signal) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.condition !== "all") params.set("condition", filters.condition);
  const query = params.toString();
  const response = await fetch("/api/conditions" + (query ? "?" + query : ""), {
    headers: { Accept: "application/json" },
    signal
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new Error(body?.error?.message || "The server could not load conditions.");
  }
  if (!isValidResponse(body)) {
    throw new Error("The server sent data in an unexpected format.");
  }
  return body;
}

const units = () => document.querySelector('input[name="units"]:checked').value;
const temp = (c) => Math.round(units() === "F" ? (c * 9) / 5 + 32 : c) + "°" + units();
const formatDate = (iso) =>
  new Date(iso).toLocaleString("en-US", {
    month: "short", day: "numeric", year: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short"
  });
const isSaved = (id) => state.saved.some((s) => s.locationId === id);
const currentFilters = () => ({
  search: $("search-input").value.trim(),
  condition: $("condition-select").value
});

function announce(message) {
  $("status").textContent = "";
  setTimeout(() => ($("status").textContent = message), 50);
}

function createCard(l) {
  const saved = isSaved(l.id);
  const fact = (term, value) => [el("dt", { textContent: term }), el("dd", { textContent: value })];
  return el("li", { className: "card" + (saved ? " is-saved" : "") },
    el("div", { className: "card-top" },
      el("div", {}, el("h3", { textContent: l.name }), el("p", { className: "region", textContent: l.region })),
      el("p", { className: "temp", textContent: temp(l.temperatureC) })),
    el("p", { className: "badge " + l.condition, textContent: ICONS[l.condition] + " " + LABELS[l.condition] }),
    el("dl", { className: "facts" },
      ...fact("Feels like", temp(l.feelsLikeC)),
      ...fact("Wind", l.windKph + " km/h"),
      ...fact("Humidity", l.humidity + "%"),
      ...fact("Precipitation", l.precipitationMm + " mm")),
    el("div", { className: "card-actions" },
      el("button", {
        type: "button",
        className: saved ? "secondary" : "",
        textContent: (saved ? "Remove " : "Save ") + l.name,
        data: { action: saved ? "remove" : "save", id: l.id }
      })));
}

function createSavedItem(entry) {
  const l = state.known.get(entry.locationId);
  const name = l ? l.name : entry.locationId;
  const summary = l ? `${temp(l.temperatureC)}, ${LABELS[l.condition]} (as of ${formatDate(l.observedAt)})` : "";
  return el("li", { className: "saved-item" },
    el("h3", { textContent: name }),
    el("p", { className: "region", textContent: summary }),
    el("div", { className: "note-field" },
      el("label", { htmlFor: "note-" + entry.locationId, textContent: "Note for " + name }),
      el("textarea", { id: "note-" + entry.locationId, value: entry.note, data: { id: entry.locationId } })),
    el("div", { className: "button-row" },
      el("button", { type: "button", className: "secondary", textContent: "Remove", data: { action: "remove", id: entry.locationId } })));
}

function renderResults() {
  const list = state.data.slice().sort(SORTERS[$("sort-select").value]);
  $("results-list").replaceChildren(...list.map(createCard));
  $("empty-state").hidden = !state.meta || list.length > 0;
  $("result-count").textContent = state.meta ? `${list.length} ${list.length === 1 ? "city" : "cities"} shown` : "";
}

function renderSaved() {
  $("saved-list").replaceChildren(...state.saved.map(createSavedItem));
  $("saved-empty").hidden = state.saved.length > 0;
}

function render() {
  const meta = state.meta;
  $("last-updated").textContent = meta?.updatedAt ? formatDate(meta.updatedAt) : "Not loaded yet";
  $("stale-note").hidden = !meta?.stale;
  renderResults();
  renderSaved();
}

function setLoading(isLoading) {
  $("loading-state").hidden = !isLoading;
  $("refresh-button").disabled = isLoading;
  $("retry-button").disabled = isLoading;
  $("results-list").setAttribute("aria-busy", String(isLoading));
  if (isLoading) {
    $("error-state").hidden = true;
    $("empty-state").hidden = true;
    $("results-list").hidden = true;
  }
}

async function loadConditions() {
  state.controller?.abort();
  const controller = new AbortController();
  state.controller = controller;
  setLoading(true);
  announce("Loading the latest conditions.");

  try {
    const body = await fetchConditions(currentFilters(), controller.signal);
    state.data = body.data;
    state.meta = body.meta;
    body.data.forEach((item) => state.known.set(item.id, item));
    $("results-list").hidden = false;
    render();
    const when = body.meta.updatedAt ? " Updated " + formatDate(body.meta.updatedAt) + "." : "";
    announce(`${body.data.length} ${body.data.length === 1 ? "city" : "cities"} shown.${when}`);
  } catch (error) {
    if (error.name === "AbortError") return;
    state.data = [];
    state.meta = null;
    render();
    $("results-list").hidden = true;
    $("error-state").querySelector("p").textContent = error.message;
    $("error-state").hidden = false;
    announce("Error. " + error.message);
  } finally {
    if (state.controller === controller) {
      state.controller = null;
      setLoading(false);
    }
  }
}

function handleAction(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const id = button.dataset.id;
  const saving = button.dataset.action === "save";
  if (saving) {
    state.saved.push({ locationId: id, note: "", savedAt: new Date().toISOString() });
  } else {
    state.saved = state.saved.filter((s) => s.locationId !== id);
  }
  const name = state.known.get(id)?.name ?? id;
  announce(name + (saving ? " saved." : " removed from saved cities."));
  render();
  (document.querySelector(`#results-list button[data-id="${id}"]`) || $("refresh-button")).focus();
}

$("refresh-button").addEventListener("click", loadConditions);
$("retry-button").addEventListener("click", loadConditions);
$("clear-filters-button").addEventListener("click", () => {
  clearTimeout(state.searchTimer);
  $("search-input").value = "";
  $("condition-select").value = "all";
  $("search-input").focus();
  loadConditions();
});
$("controls").addEventListener("submit", (event) => event.preventDefault());
$("search-input").addEventListener("input", () => {
  clearTimeout(state.searchTimer);
  state.searchTimer = setTimeout(loadConditions, 350);
});
$("condition-select").addEventListener("change", () => {
  clearTimeout(state.searchTimer);
  loadConditions();
});
$("sort-select").addEventListener("change", renderResults);
document.querySelectorAll('input[name="units"]').forEach((input) => input.addEventListener("change", render));
$("results-list").addEventListener("click", handleAction);
$("saved-list").addEventListener("click", handleAction);
$("saved-list").addEventListener("input", (event) => {
  const entry = state.saved.find((s) => s.locationId === event.target.dataset.id);
  if (entry) entry.note = event.target.value;
});

loadConditions();
