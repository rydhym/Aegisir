const labels = [
  ["supported", "Supported"], ["partially_supported", "Partially supported"],
  ["unsupported", "Unsupported"], ["contradicted", "Contradicted"], ["unverifiable", "Unverifiable"]
];
const byId = (id) => document.getElementById(id);
let taskSet; let taskSetSha256; let tasksById; let sessionCode; let storageKey;
let itemOrder = []; let annotations = new Map(); let index = 0; let dirty = false;

boot().catch((error) => {
  byId("progress").textContent = "The frozen annotation packet could not be verified. Stop and contact the study operator.";
  console.error(error);
});

async function boot() {
  const response = await fetch("/api/tasks", { cache: "no-store" });
  if (!response.ok) throw new Error(`Task request failed with ${response.status}`);
  const expectedHash = response.headers.get("X-AegisIR-Task-SHA256");
  const rawTasks = await response.text();
  if (rawTasks.length > 2_000_000) throw new Error("Task packet exceeds the frozen size boundary");
  taskSetSha256 = await hashText(rawTasks);
  if (!expectedHash || expectedHash !== taskSetSha256) throw new Error("Task packet does not match the server-side frozen hash");
  taskSet = await validateTaskSet(JSON.parse(rawTasks));
  tasksById = new Map(taskSet.tasks.map((task) => [task.taskId, task]));
  byId("progress").textContent = `Verified ${taskSet.taskCount} blinded items · rubric ${taskSet.rubricVersion}`;
  byId("start").hidden = false;
}

async function validateTaskSet(value) {
  const expectedKeys = ["annotationGuideSha256", "blindedSourceId", "referenceAnswersIncluded", "rubricVersion", "scenario", "schemaVersion", "studyId", "taskCount", "tasks"];
  if (!hasExactKeys(value, expectedKeys) || value.schemaVersion !== "2.0" || value.studyId !== "aegisir-source01-fake-auth-002" || value.scenario !== "fake_auth" || value.blindedSourceId !== "source-01" || value.rubricVersion !== "1.0" || !/^[a-f0-9]{64}$/.test(value.annotationGuideSha256) || value.referenceAnswersIncluded !== false || value.taskCount !== 16 || !Array.isArray(value.tasks) || value.tasks.length !== 16) {
    throw new Error("Invalid or mismatched task manifest");
  }
  const taskIds = new Set(); const evidenceHashes = new Map();
  for (const task of value.tasks) {
    if (!hasExactKeys(task, ["citationScope", "citations", "claimText", "questionText", "taskId"]) || !/^item-[a-f0-9]{16}$/.test(task.taskId) || taskIds.has(task.taskId) || !boundedString(task.questionText, 1, 1000) || !boundedString(task.claimText, 1, 2000) || task.citationScope !== "report-answer" || !Array.isArray(task.citations) || task.citations.length < 1 || task.citations.length > 8) throw new Error("Invalid annotation task");
    taskIds.add(task.taskId); const citationIds = new Set();
    for (const citation of task.citations) {
      if (!hasExactKeys(citation, ["documentId", "excerpt", "excerptSha256"]) || !/^evidence-\d{2}$/.test(citation.documentId) || citationIds.has(citation.documentId) || !boundedString(citation.excerpt, 1, 25000) || !/^[a-f0-9]{64}$/.test(citation.excerptSha256) || citation.excerpt.includes('"query_file"')) throw new Error("Invalid evidence citation");
      if (await hashText(citation.excerpt) !== citation.excerptSha256) throw new Error("Evidence excerpt hash mismatch");
      const priorHash = evidenceHashes.get(citation.documentId);
      if (priorHash && priorHash !== citation.excerptSha256) throw new Error("A blinded evidence ID maps to inconsistent content");
      evidenceHashes.set(citation.documentId, citation.excerptSha256); citationIds.add(citation.documentId);
    }
  }
  if (evidenceHashes.size !== 8) throw new Error("Frozen evidence corpus must contain eight neutral documents");
  return value;
}

function startSession() {
  const error = byId("start-error"); error.textContent = ""; byId("clear-corrupt").hidden = true;
  const candidateCode = byId("session-code").value.trim();
  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(candidateCode) || !byId("guide-ack").checked) {
    error.textContent = "Enter your assigned pseudonymous code and confirm that you read the guide."; return;
  }
  sessionCode = candidateCode; storageKey = `aegisir:v2:${taskSetSha256}:${sessionCode}`;
  const stored = readStoredState();
  if (stored === null) {
    error.textContent = "Stored progress for this code is corrupt. Clear it or use the correct assigned code.";
    byId("clear-corrupt").hidden = false; return;
  }
  itemOrder = stored.itemOrder ?? shuffled(taskSet.tasks.map((task) => task.taskId));
  annotations = new Map(Object.entries(stored.annotations ?? {}));
  index = Number.isInteger(stored.index) ? stored.index : 0;
  if (!persist()) return;
  byId("start").hidden = true; byId("export-session").textContent = sessionCode; render();
}

function readStoredState() {
  let raw;
  try { raw = localStorage.getItem(storageKey); }
  catch { byId("start-error").textContent = "Browser storage is unavailable. Use a browser profile that permits local storage."; return null; }
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || !validOrder(value.itemOrder) || !Number.isInteger(value.index) || value.index < 0 || value.index >= taskSet.taskCount || !value.annotations || typeof value.annotations !== "object" || Array.isArray(value.annotations)) return null;
    for (const [taskId, annotation] of Object.entries(value.annotations)) {
      const task = tasksById.get(taskId);
      if (!task || !validAnnotation(annotation, task)) return null;
    }
    return value;
  } catch { return null; }
}

function validOrder(value) {
  return Array.isArray(value) && value.length === tasksById.size && new Set(value).size === tasksById.size && value.every((id) => tasksById.has(id));
}

function validAnnotation(value, task) {
  if (!task || !hasExactKeys(value, ["label", "rationale", "selectedCitationIds", "taskId"]) || value.taskId !== task.taskId || !labels.some(([label]) => label === value.label) || !boundedString(value.rationale, 2, 5000) || !Array.isArray(value.selectedCitationIds) || value.selectedCitationIds.length < 1 || value.selectedCitationIds.length > 8 || new Set(value.selectedCitationIds).size !== value.selectedCitationIds.length) return false;
  const allowed = new Set(task.citations.map((citation) => citation.documentId));
  return value.selectedCitationIds.every((id) => typeof id === "string" && allowed.has(id));
}

function shuffled(values) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const random = new Uint32Array(1); crypto.getRandomValues(random); const j = random[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ index, itemOrder, annotations: Object.fromEntries(annotations) }));
    return true;
  } catch {
    byId("start-error").textContent = "Progress could not be saved locally. Stop and use another browser profile."; return false;
  }
}

function render() {
  const task = tasksById.get(itemOrder[index]); const annotation = annotations.get(task.taskId);
  byId("progress").textContent = `Task ${index + 1} of ${itemOrder.length} · ${annotations.size} labeled · saved locally`;
  byId("question").textContent = task.questionText;
  byId("claim").textContent = task.claimText; byId("rationale").value = annotation?.rationale ?? "";
  const evidence = byId("evidence"); evidence.replaceChildren();
  task.citations.forEach((citation) => {
    const article = document.createElement("article"); const heading = document.createElement("h3");
    const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.name = "selected-evidence"; checkbox.value = citation.documentId; checkbox.checked = annotation?.selectedCitationIds.includes(citation.documentId) ?? false;
    heading.append(checkbox, document.createTextNode(` ${citation.documentId}`));
    const pre = document.createElement("pre"); pre.textContent = citation.excerpt; article.append(heading, pre); evidence.append(article);
  });
  const labelRoot = byId("labels"); labelRoot.replaceChildren();
  labels.forEach(([value, text]) => {
    const label = document.createElement("label"); const input = document.createElement("input"); input.type = "radio"; input.name = "verdict"; input.value = value; input.checked = annotation?.label === value;
    label.append(input, document.createTextNode(` ${text}`)); labelRoot.append(label);
  });
  byId("previous").disabled = index === 0; byId("task").hidden = false; byId("export").hidden = annotations.size !== taskSet.taskCount;
  byId("task-error").textContent = ""; dirty = false;
}

function saveCurrent() {
  const task = tasksById.get(itemOrder[index]);
  const candidate = {
    taskId: task.taskId,
    label: document.querySelector('input[name="verdict"]:checked')?.value,
    rationale: byId("rationale").value.trim(),
    selectedCitationIds: [...document.querySelectorAll('input[name="selected-evidence"]:checked')].map((input) => input.value)
  };
  if (!validAnnotation(candidate, task)) {
    byId("task-error").textContent = "Choose one verdict, select at least one evidence source used, and provide a 2–5000 character rationale."; return false;
  }
  annotations.set(task.taskId, candidate); dirty = false; return persist();
}

function buildSubmission() {
  return {
    schemaVersion: "2.0", taskSetSha256, rubricVersion: taskSet.rubricVersion,
    annotationGuideSha256: taskSet.annotationGuideSha256, annotatorId: sessionCode,
    rubricAcknowledged: true, independent: true, referenceAnswersViewed: false,
    itemOrder, annotations: taskSet.tasks.map((task) => annotations.get(task.taskId))
  };
}

function validSubmission(value) {
  if (!hasExactKeys(value, ["annotationGuideSha256", "annotations", "annotatorId", "independent", "itemOrder", "referenceAnswersViewed", "rubricAcknowledged", "rubricVersion", "schemaVersion", "taskSetSha256"]) || value.schemaVersion !== "2.0" || value.taskSetSha256 !== taskSetSha256 || value.rubricVersion !== taskSet.rubricVersion || value.annotationGuideSha256 !== taskSet.annotationGuideSha256 || value.annotatorId !== sessionCode || value.rubricAcknowledged !== true || value.independent !== true || value.referenceAnswersViewed !== false || !validOrder(value.itemOrder) || !Array.isArray(value.annotations) || value.annotations.length !== taskSet.taskCount) return false;
  return value.annotations.every((annotation) => annotation && validAnnotation(annotation, tasksById.get(annotation.taskId)));
}

function hasExactKeys(value, expected) {
  return value && typeof value === "object" && !Array.isArray(value) && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...expected].sort());
}

function boundedString(value, minimum, maximum) { return typeof value === "string" && value.length >= minimum && value.length <= maximum; }
async function hashText(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

byId("begin").addEventListener("click", startSession);
byId("clear-corrupt").addEventListener("click", () => {
  if (storageKey && confirm(`Permanently clear corrupt local progress for ${sessionCode}?`)) { localStorage.removeItem(storageKey); location.reload(); }
});
byId("task").addEventListener("input", () => { dirty = true; byId("progress").textContent = `Task ${index + 1} of ${itemOrder.length} · ${annotations.size} labeled · unsaved changes`; });
byId("previous").addEventListener("click", () => { if (saveCurrent()) { index -= 1; persist(); render(); } });
byId("next").addEventListener("click", () => {
  if (saveCurrent()) { index = Math.min(index + 1, itemOrder.length - 1); persist(); render(); if (annotations.size === taskSet.taskCount) byId("export").scrollIntoView({ behavior: "smooth" }); }
});
byId("download").addEventListener("click", () => {
  const error = byId("export-error"); error.textContent = "";
  if (!byId("independent").checked || !byId("no-reference").checked || annotations.size !== taskSet.taskCount) { error.textContent = "Complete every task and confirm both declarations."; return; }
  const submission = buildSubmission();
  if (!validSubmission(submission)) { error.textContent = "The completed annotation failed strict validation. Stop and contact the study operator."; return; }
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(submission, null, 2)}\n`], { type: "application/json;charset=utf-8" }));
  const link = document.createElement("a"); link.href = url; link.download = `aegisir-annotation-${sessionCode}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
});
byId("reset").addEventListener("click", () => {
  if (confirm(`Permanently clear local progress for ${sessionCode}? Export first.`)) { localStorage.removeItem(storageKey); location.reload(); }
});
window.addEventListener("beforeunload", (event) => { if (dirty) event.preventDefault(); });
