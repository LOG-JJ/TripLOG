(function () {
  "use strict";
  const R = window.TripLogSyncRepository, controller = window.TripLog.sync.controller;
  const forms = new Set(["itineraryForm", "expenseForm"]);
  const memory = new Map();
  const account = () => controller.engine.status().active ? controller.engine.status().accountId : "";
  const key = (formId, tripId, editId) => JSON.stringify([account(), tripId, formId, editId || "new"]);
  // The plan editor redraws its own controls, so it says when it changed.
  const keep = (formId = "itineraryForm") => {
    const form = document.querySelector(`#${formId}`);
    if (formId === "expenseForm") storeExpense(); else if (form) store(form);
  };
  // The expense form keeps its draft as an object, not as fields of the page.
  const LABELS = { name: "내용", amount: "금액", code: "통화", note: "메모" };
  function storeExpense() {
    const sheet = window.TripLog.features.expenses.sheet, draft = sheet.snapshot(); if (!draft) return;
    const tripId = state.id, editId = sheet.editId();
    write({ tripId, accountId: account(), formId: "expenseForm", editId, draft: JSON.parse(JSON.stringify(draft)),
      fields: Object.fromEntries(Object.entries(LABELS).map(([key, label]) => [label, { value: String(draft[key] ?? "") }])) });
  }
  function store(form) {
    const tripId = state.id, editId = editingItineraryId;
    if (!itineraryDraft) return;
    write({ tripId, accountId: account(), formId: form.id, editId, fields: {}, ...itineraryDraftSnapshot() });
  }
  function write(value) {
    const { tripId } = value, id = key(value.formId, tripId, value.editId), row = { id, value, savedAt: Date.now(), persisted: false };
    memory.set(id, row);
    controller.localWrite(tripId, 1);
    R.draft(id, value).then(() => { if (memory.get(id) === row) row.persisted = true; }).catch(error => controller.setLocalFailure(error, tripId))
      .finally(() => controller.localWrite(tripId, -1));
  }
  async function clear(formId, tripId, editId) {
    const id = key(formId, tripId, editId); memory.delete(id);
    try { await R.draft(id, null); }
    catch (_) { /* A saved item stays saved; an extra recovery draft is harmless. */ }
  }
  function inMemory(tripId) { return [...memory.values()].filter(row => row.value.accountId === account() && (!tripId || row.value.tripId === tripId)); }
  async function list(tripId) {
    const stored = (await R.drafts(tripId)).filter(row => row.value.accountId === account() && forms.has(row.value.formId));
    return [...new Map([...stored, ...inMemory(tripId)].map(row => [row.id,row])).values()];
  }
  function resume(row) {
    const draft = row.value;
    if (draft.tripId !== state.id || draft.accountId !== account()) throw new Error("원래 여행과 계정에서 열 수 있음");
    // Drafts of the earlier expense form only hold its raw fields.
    if (draft.formId === "expenseForm" && !draft.draft) throw new Error("미리보기 내용을 복사해 새 지출에 붙여넣기");
    document.querySelector("#triplogSyncStatus")?.close();
    if (draft.formId === "expenseForm") { setActivePage("budget"); window.TripLog.features.expenses.sheet.resume(draft); return; }
    setActivePage("itinerary");
    window.TripLog.features.itinerary.workspace.resume(draft);
  }
  async function discard(row) {
    await R.draft(row.id, null);
    if (memory.get(row.id)?.savedAt === row.savedAt) memory.delete(row.id);
  }
  window.TripLog.register("sync.drafts", { keep, clear, list, resume, inMemory, discard });
})();
