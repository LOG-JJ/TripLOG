const settlementMemberEmojis = ["👤", "🧳", "📸", "🎒", "🗺️", "☕", "🚕", "🎟️", "🍜"];

function getCompanionEmoji(index = 0) {
  return settlementMemberEmojis[index % settlementMemberEmojis.length];
}

function renderSettlementEditors() {
  const members = document.querySelector('#settlementMembersList');
  const legacy = document.querySelector('#settlementIndividualSpentInputs');
  if (members) renderSettlementMemberChips(members, state.companions || []);
  if (legacy) renderCompanionSpentInputs(legacy, state.companions || []);
}

function renderSettlementMemberChips(membersListWrap, companions) {
  membersListWrap.replaceChildren();

  const leaderChip = document.createElement("div");
  leaderChip.className = "settlement-member-chip leader";
  leaderChip.innerHTML = `
    <span class="settlement-member-avatar">👑</span>
    <span>${escapeHtml(getSettlementMembers().find(member => member.isLeader)?.name || '여행 대표')}</span>
  `;
  membersListWrap.appendChild(leaderChip);

  companions.forEach((companion, index) => {
    const chip = document.createElement("div");
    chip.className = "settlement-member-chip";
    chip.innerHTML = `
      <span class="settlement-member-avatar">${getCompanionEmoji(index)}</span>
      <span>${escapeHtml(companion.name)}</span>
      <button type="button" class="companion-delete-btn" data-index="${index}" title="정산 멤버 삭제" aria-label="${escapeHtml(companion.name)} 정산 멤버 삭제">&times;</button>
    `;
    chip.querySelector(".companion-delete-btn").addEventListener("click", () => {
      deleteCompanion(index);
    });
    membersListWrap.appendChild(chip);
  });
}

function renderCompanionSpentInputs(mount, companions) {
  const pending = companions.filter(person => Number(person.individualSpent || 0) !== 0);
  mount.replaceChildren();
  mount.hidden = !pending.length;
  if (!pending.length) return;
  const note = document.createElement('p');
  note.className = 'rd-muted';
  note.textContent = '예전 추가 지출: ' + pending.map(person => person.name + ' ' + formatWon(person.individualSpent)).join(' · ') + '. 정산 화면에서 확인 후 지출 내역으로 옮기기';
  mount.appendChild(note);
}

window.TripLog.register("features.settlement.render", { renderSettlementEditors });
