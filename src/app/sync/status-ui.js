(function () {
  "use strict";
  const R = window.TripLogSyncRepository, M = window.TripLogSyncModel;
  const controller = window.TripLog.sync.controller;
  const P = window.TripLog.sync.presentation;
  let dialog, content, selected = "notes", viewedTrip, busy = false, drawing = 0;
  const element = (tag, text, className) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
  function button(label, action) { const node = element("button", label, "rd-button"); node.type = "button"; node.addEventListener("click", action); return node; }
  function icon(name) { const node = element("i", null, `ph ph-${name}`); node.setAttribute("aria-hidden", "true"); return node; }
  async function perform(fn) {
    if (busy) return;
    busy = true;
    const controls = [...content.querySelectorAll("button")].map(node => [node, node.disabled]);
    for (const [node] of controls) node.disabled = true;
    content.setAttribute("aria-busy", "true");
    try { await fn(); await draw(); }
    catch (error) { const message = element("p", error.message || "처리하지 못함. 다시 시도", "sync-error"); message.setAttribute("role", "alert"); content.prepend(message); }
    finally { busy = false; content.setAttribute("aria-busy", "false"); for (const [node, disabled] of controls) if (node.isConnected) node.disabled = disabled; }
  }
  async function exportDiagnostics() {
    const identity = controller.engine.status();
    const records = (await R.all()).filter(r => (!r.accountId || r.accountId === identity.accountId) && (!r.projectId || r.projectId === identity.projectId));
    const report = { schemaVersion: 1, protocolVersion: 2, generatedAt: new Date().toISOString(), online: navigator.onLine, userAgent: navigator.userAgent,
      connected: identity.active, errorCode: identity.error?.code || null, requestId: identity.error?.requestId || null,
      trips: records.map(r => ({ tripId: r.localId, serverConnected: Boolean(r.serverId), cursor: r.cursor, revision: r.localRevision, role: r.role, pendingCount: r.queue.length, conflictCount: r.conflicts.length, lastConfirmedAt: r.lastConfirmedAt,
        operations: r.queue.map(q => ({ operationId: q.id, status: q.status, createdAt: q.createdAt, transmitted: Boolean(q.request), dependencyCount: q.dependsOn.length })) })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `TripLOG-진단-${Date.now()}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function render() {
    const control = els.itineraryPageButton;
    if (!control) return;
    const status = controller.status();
    const compact = P.badge(status, R.cached(state.id));
    control.dataset.syncTone = status.tone;
    control.dataset.syncMotion = compact.motion;
    control.classList.remove("is-dirty", "is-syncing", "is-synced", "is-warning");
    control.disabled = false;
    control.title = `${status.label}${compact.label !== status.label ? ` · ${compact.label}` : ""} · 저장 상태 자세히 보기`;
    control.setAttribute("aria-label", control.title);
    control.setAttribute("aria-haspopup", "dialog");
    control.setAttribute("aria-busy", "false");
    let label = control.querySelector("[data-sync-label]");
    if (!label || !control.querySelector(".sync-cloud")) {
      const cloud = element("span", null, "sync-cloud"); cloud.setAttribute("aria-hidden", "true");
      const outline = element("span", null, "sync-cloud-outline");
      // The same cloud as the redesign icon set, tinted by the save state.
      const cloudShape = window.TripLog.ui.icons.paths.cloud;
      outline.innerHTML = `<svg class="tk-svg" width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="${cloudShape.f}" fill="var(--sync-fill, none)" transform="translate(1.3 1.3)"/><path d="${cloudShape.f}" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/></svg>`;
      const symbol = icon(compact.icon); symbol.classList.add("sync-badge-icon");
      cloud.append(outline, symbol, element("span", null, "sync-badge-dot"));
      label = element("span", null, "sync-badge-label"); label.dataset.syncLabel = "";
      control.replaceChildren(cloud, label);
    }
    control.querySelector(".sync-badge-icon").className = `ph ph-${compact.icon} sync-badge-icon`;
    label.textContent = compact.label;
    if (dialog?.open) updateHeader();
    if (dialog?.open && viewedTrip !== state.id) { viewedTrip = state.id; draw(); }
  }
  const TABS = [["notes", "공동 메모", "edit", "yellow"], ["comments", "댓글", "chat", "sky"], ["settlement", "정산 확정", "coin", "mint"], ["activity", "변경 기록", "clock", "pink"], ["recovery", "보관함", "pack", "lilac"]];
  function updateHeader() {
    dialog.querySelector("#triplogSyncTitle").textContent = TABS.find(row => row[0] === selected)[1];
    for (const tab of dialog.querySelectorAll("[data-sync-tab]")) {
      if (tab.dataset.syncTab === selected) tab.setAttribute("aria-current", "page"); else tab.removeAttribute("aria-current");
    }
    content.setAttribute("aria-labelledby", `sync-menu-${selected}`);
  }
  function empty(symbol, label) { const node = element("div", null, "sync-empty"); node.innerHTML = window.TripLog.ui.kit.ic(symbol, 40, "lilac"); node.append(element("p", label)); return node; }
  function describe(patch) {
    const names = { itinerary: "일정", expense: "지출", packing: "준비물", participant: "참여자", reservation: "예약", trip: "여행 정보", settings: "설정", split: "분담", share: "분담", progress: "진행 상태", note_update: "공동 메모", comment: "댓글" };
    return `${names[patch.kind] || patch.kind} ${patch.action === "delete" ? "삭제" : patch.action === "create" ? "추가" : "변경"}`;
  }
  async function draw() {
    if (!dialog?.open) return;
    if (selected === "settlement" && document.activeElement?.id === "triplogSettlementLeader" && !busy) return;
    const tripId = state.id;
    const token = ++drawing, tab = selected;
    viewedTrip = tripId;
    const record = await R.read(tripId);
    const stale = () => token !== drawing || tripId !== state.id || !dialog.open || tab !== selected;
    if (stale()) return;
    updateHeader();
    if (selected === "notes") { window.TripLog.sync.comments?.unmount(); await window.TripLog.sync.notes?.mount(content, tripId); return; }
    window.TripLog.sync.notes?.unmount();
    if (selected === "comments") { await window.TripLog.sync.comments?.mount(content, tripId); return; }
    window.TripLog.sync.comments?.unmount();
    content.replaceChildren();
    if (selected === "recovery") {
      const identity = controller.engine.status();
      const archived = (await R.all()).filter(r => !r.removedAt && (r.hidden || r.archivedAt) && (!r.accountId || r.accountId === identity.accountId) && (!r.projectId || r.projectId === identity.projectId));
      if (stale()) return;
      for (const trip of archived) {
        const card = element("section", null, "sync-conflict"); card.append(element("strong", `${trip.snapshot.tripName}, 보관된 여행`));
        if (!trip.archivedAt || trip.role === "owner") card.append(button("여행 다시 열기", () => perform(async () => {
          if (trip.serverId && trip.role === "owner") await controller.engine.control(trip.localId, "restore", {});
          await R.update(trip.localId, r => ({ ...r, hidden: false, archivedAt: null }));
          await controller.engine.refresh();
        })));
        content.append(card);
      }
      const drafts = await window.TripLog.sync.drafts.list(tripId);
      if (stale()) return;
      for (const draft of drafts) {
        const card = element("section", null, "sync-conflict");
        card.append(element("strong", draft.value.formId === "itineraryForm" ? "작성 중이던 일정 초안" : "작성 중이던 지출 초안"), element("p", new Date(draft.savedAt).toLocaleString("ko-KR")));
        const details = element("details"); details.append(element("summary", "입력 내용 미리보기"));
        for (const value of Object.values(draft.value.fields)) if (value.value) details.append(element("p", value.value));
        card.append(details);
        if (draft.value.formId === "itineraryForm" || draft.value.draft) card.append(button(draft.value.formId === "itineraryForm" ? "이어서 작성" : "이어서 작성", () => window.TripLog.sync.drafts.resume(draft)));
        card.append(button("초안 삭제", async () => {
          if (busy) return;
          const accountId = controller.engine.status().accountId;
          const subject = draft.value.formId === 'itineraryForm' ? '작성 중인 일정' : '작성 중인 지출';
          if (!await window.TripLog.ui.confirmation.ask({ kind: 'draft', subject }) || state.id !== tripId || controller.engine.status().accountId !== accountId) return;
          await perform(async () => {
            const latest = (await window.TripLog.sync.drafts.list(tripId)).find(row => row.id === draft.id);
            if (!latest) return;
            if (latest.savedAt !== draft.savedAt) throw new Error('초안 변경됨. 다시 확인');
            await window.TripLog.sync.drafts.discard(latest);
          });
        }));
        content.append(card);
      }
      if (!content.children.length) content.append(empty("pack", "보관된 여행과 초안 없음"));
      content.append(button("저장 기록 열기", () => { dialog.close(); window.TripLog.features.settings.history.open(); }));
    } else if (selected === "settlement") {
      const result = await controller.request("settlement-preview", tripId);
      if (stale()) return;
      const money = value => `${Number(value).toLocaleString("ko-KR")}원`;
      content.append(element("h3", money(result.calculation.total)), element("p", "서버에서 다시 계산한 공유 지출, 송금은 별도"));
      const leaderLabel = element("label", "기본 결제자 이름"); leaderLabel.htmlFor = "triplogSettlementLeader";
      const leader = element("input"); leader.id = "triplogSettlementLeader"; leader.maxLength = 80; leader.value = record.snapshot.settlement?.leaderName || "여행 대표";
      if (record.role !== "viewer" && !record.archivedAt) content.append(leaderLabel, leader, button("이름 저장", () => perform(async () => {
        const value = leader.value.trim(); if (!value) throw new Error("기본 결제자 이름 입력");
        const snapshot = M.clone(record.snapshot); snapshot.settlement.leaderName = value;
        await R.save(snapshot, record.snapshot);
      })), element("p", "여행장이 바뀌어도 기본 결제자 유지"));
      for (const member of result.calculation.members) content.append(element("p", `${member.name}, 결제 ${money(member.paid)}, 부담 ${money(member.owed)}`));
      for (const transfer of result.calculation.transfers) {
        const name = key => result.calculation.members.find(m => m.key === key)?.name || "동행";
        content.append(element("p", `${name(transfer.from)} → ${name(transfer.to)}, ${money(transfer.amount)}`));
      }
      if (result.finalized) content.append(element("p", result.stale ? "확정 후 금액·분담·참여자 변경됨" : `현재 내용 확정됨, ${new Date(result.finalized.created_at).toLocaleString("ko-KR")}`));
      const blocked = record.queue.length || record.conflicts.length || record.role === "viewer" || record.archivedAt || window.TripLog.sync.drafts.inMemory(tripId).length;
      if (blocked) content.append(element("p", "초안·저장 대기·충돌 정리 후 확정 가능"));
      const operationId = M.uuid();
      const finalize = button("정산 확정", () => perform(async () => {
        const current = await R.read(tripId);
        if (current.queue.length || current.conflicts.length) throw new Error("저장 대기 중인 변경 있음. 저장 후 다시 확인");
        const response = await controller.request("settlement-finalize", tripId, { operationId, sourceHash: result.sourceHash });
        await R.update(tripId, r => ({ ...r, finalizedSettlement: response.finalized }));
      }));
      finalize.disabled = Boolean(blocked || (result.finalized && !result.stale)); content.append(finalize);
    } else if (selected === "activity") {
      const result = await controller.request("history", tripId);
      if (stale()) return;
      if (!result.history.length) content.append(empty("clock", "변경 기록 없음"));
      for (const entry of result.history) {
        const card = element("section", null, "sync-conflict");
        const said = window.TripLog.features.settings.people.summary(entry);
        card.append(element("strong", said?.title || `변경 ${entry.sequence}`), element("p", [said?.who, window.TripLog.features.settings.people.stamp(entry.created_at)].filter(Boolean).join(" ")));
        if (entry.changes.length > 1) for (const row of entry.changes) card.append(element("p", describe({ kind: row.kind, action: row.deleted_at ? "delete" : "patch" })));
        if ((record.role === "owner" || entry.actor_id === controller.engine.status().accountId) && record.role !== "viewer" && !entry.changes.some(row => row.kind === "note_update")) card.append(button("되돌리기", () => perform(async () => {
          if (!await window.TripLog.ui.confirmation.ask({ title: '변경 되돌리기', subject: said?.title || `변경 ${entry.sequence}`, message: '삭제한 내용도 복원, 모든 기기에 반영', confirmLabel: '되돌리기' }) || state.id !== tripId) return;
          try { await controller.engine.control(tripId, "restore-change", { sequence: entry.sequence, operationId: M.uuid() }); }
          catch (error) { if ((error.code || error.message) === "HISTORY_CHANGED") throw new Error("이후 수정된 항목이 있어 최신 내용 유지"); throw error; }
          await controller.engine.refresh();
        })));
        content.append(card);
      }
    }
  }
  function setup() {
    if (dialog) return;
    dialog = element("dialog", null, "sync-panel"); dialog.id = "triplogSyncStatus"; dialog.setAttribute("aria-labelledby", "triplogSyncTitle");
    const header = element("header", null, "sync-panel-header");
    const heading = element("h2", "공동 작업"); heading.id = "triplogSyncTitle"; heading.tabIndex = -1;
    const close = button("", () => dialog.close()); close.className = "sync-close"; close.setAttribute("aria-label", "닫기"); close.innerHTML = window.TripLog.ui.kit.ic("x", 24);
    header.append(heading, close); dialog.append(header);
    const tabs = element("nav", null, "sync-tabs"); tabs.setAttribute("aria-label", "공동 작업 메뉴");
    for (const [value, label, symbol, tone] of TABS) {
      const tab = button("", () => { selected = value; updateHeader(); draw().catch(error => { content.replaceChildren(element("p", error.message, "sync-error")); }); });
      tab.id = `sync-menu-${value}`; tab.dataset.syncTab = value; tab.innerHTML = `${window.TripLog.ui.kit.ic(symbol, 23, tone)}<span>${label}</span>`; tabs.append(tab);
    }
    content = element("div", null, "sync-content");
    content.setAttribute("role", "region");
    const workspace = element("div", null, "sync-workspace"); workspace.append(tabs, content); dialog.append(workspace); document.body.append(dialog);
    dialog.addEventListener("close", () => { drawing++; window.TripLog.sync.notes?.unmount(); window.TripLog.sync.comments?.unmount(); });
    window.addEventListener("triplog:sync-status", render);
    window.addEventListener("offline", render);
    window.addEventListener("online", render);
    R.subscribe(() => { render(); if (dialog.open && selected === "settlement" && !busy) draw().catch(() => {}); });
    render();
  }
  // The cloud button opens the state of saving; these are the shared pages under it.
  function openPanel(tab = "notes") {
    setup(); selected = TABS.some(row => row[0] === tab) ? tab : "notes"; viewedTrip = state.id; content.replaceChildren();
    if (!dialog.open) window.TripLog.ui.dialog.open(dialog, { returnFocus: document.activeElement });
    updateHeader(); draw().catch(error => content.replaceChildren(element("p", error.message, "sync-error")));
  }
  function open(tab = "") { if (typeof tab === "string" && tab && tab !== "status") openPanel(tab); else window.TripLog.features.settings.saving.open(); }
  window.TripLog.register("sync.statusUi", { setup, render, open, openPanel, diagnose: exportDiagnostics });
})();
