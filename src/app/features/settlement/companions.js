function addCompanion(name) {
  name = name.trim();
  if (!name) return;
  
  if (!state.companions) state.companions = [];
  
  // Prevent duplicate names
  if (state.companions.some(c => c.name === name) || name === "방장" || name === "나") {
    showToast("이미 있는 이름");
    return;
  }

  state.companions.push({ id: createId(), name, individualSpent: 0 });
  saveAndRender();
}

async function deleteCompanion(index) {
  if (!state.companions) return false;
  const tripId = state.id;
  const member = state.companions[index];
  if (!member) return false;
  if (Number(member.individualSpent || 0) !== 0) {
    showToast('예전 추가 지출을 지출 내역으로 먼저 옮기기'); return false;
  }
  const hasPayments = () => state.entries.some(entry => entry.payerKey === getCompanionSettlementKey(member));
  if (hasPayments()) {
    showToast({ title: "삭제 불가", note: "결제한 지출의 결제자 먼저 변경", icon: "alert", tone: "yellow" }); return false;
  }
  const hasShares = () => Object.values(state.settlement?.itemSplits || {}).some(split => split?.mode === 'custom' && Number(split.shares?.[getCompanionSettlementKey(member)] || 0) !== 0);
  if (hasShares()) { showToast({ title: '삭제 불가', note: '지출의 분담액 먼저 조정', icon: 'alert', tone: 'yellow' }); return false; }
  if (!await window.TripLog.ui.confirmation.ask({ kind: 'companion', subject: member.name }) || state.id !== tripId) return false;
  const current = state.companions.find(item => item.id === member.id);
  if (!current) return false;
  if (Number(current.individualSpent || 0) !== 0) { showToast('추가 지출 변경됨. 금액 먼저 확인'); return false; }
  if (hasPayments()) { showToast('결제 내역 변경됨. 결제자 먼저 확인'); return false; }
  if (hasShares()) { showToast('분담 내역 변경됨. 분담액 먼저 확인'); return false; }
  const previous = { companions: state.companions, settlement: state.settlement };
  state.companions = state.companions.filter(item => item.id !== current.id);
  state.settlement = JSON.parse(JSON.stringify(state.settlement || {}));
  window.TripLog.persistence.stateStorage.markDeletedEntity("participant", current.id);
  if (state.settlement.customShares) {
    delete state.settlement.customShares[getCompanionSettlementKey(current)];
  }
  if (state.settlement.itemSplits) {
    const removedKey = getCompanionSettlementKey(current);
    Object.values(state.settlement.itemSplits).forEach((split) => {
      if (split?.shares) delete split.shares[removedKey];
    });
  }
  if (!await saveAndRender()) {
    if (state.id === tripId) { Object.assign(state, previous); render(); }
    showToast('정산 멤버 삭제 실패. 다시 시도'); return false;
  }
  if (window.TripLogSyncRepository?.cached(tripId)?.snapshot.companions.some(item => item.id === current.id)) {
    showToast('다른 변경과 겹쳐 삭제 안 함. 저장 상태 확인'); return false;
  }
  if (state.id === tripId) showToast({ title: '정산 멤버 삭제', note: member.name, icon: 'trash', tone: 'pink' });
  return true;
}

function updateCompanionSpent(index, amount) {
  if (!state.companions || !state.companions[index]) return;
  state.companions[index].individualSpent = Math.max(0, amount);
  saveAndRender();
}

window.TripLog.register("features.settlement.companions", {
  addCompanion,
  deleteCompanion,
  updateCompanionSpent,
});
