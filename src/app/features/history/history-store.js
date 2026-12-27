function loadHistoryRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY));
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((record) => record?.id && record?.timestamp && record?.state && isArchiveInCurrentScope(record))
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  } catch {
    return [];
  }
}

function saveHistoryRecords() {
  writeLegacyArchiveMirror(historyRecords);
}

async function refreshHistoryRecordsFromDb() {
  try {
    historyRecords = (await loadArchiveRecords()).filter(isArchiveInCurrentScope);
    writeLegacyArchiveMirror(historyRecords);
    return historyRecords;
  } catch (error) {
    console.warn("Archive refresh failed:", error);
    return historyRecords;
  }
}

function saveCurrentSnapshot() {
  const snapshot = getStateSnapshot();
  const record = createArchiveRecord(snapshot, "manual");

  historyRecords = [record, ...historyRecords].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  try {
    saveHistoryRecords();
    saveArchiveRecord(record)
      .then(() => refreshHistoryRecordsFromDb())
      .catch((error) => {
        console.warn("IndexedDB save failed:", error);
          });
  } catch {
    historyRecords = historyRecords.filter((row) => row.id !== record.id);
    showToast({ title: "저장 실패", note: "브라우저 저장 공간 부족", icon: "alert", tone: "yellow" });
    return false;
  }
  return true;
}

async function exportHistoryJson({ quiet = false } = {}) {
  try {
    const records = await refreshHistoryRecordsFromDb();
    const payload = window.TripLog.sync?.backup ? await window.TripLog.sync.backup.build(records) : buildArchiveExportPayload(records);
    downloadArchiveJson(payload);
    const missing = payload.missingAttachments?.length || 0;
    showToast({ title: "백업 파일 저장", note: missing ? `첨부 ${missing}개는 연결 후 다시 백업` : `여행 ${payload.trips?.length || 0}개, 저장 기록 ${records.length}개`, icon: "down2", tone: missing ? "yellow" : "sky" });
    return true;
  } catch (error) {
    console.warn("Backup failed:", error);
    if (!quiet) showToast({ title: "백업 실패", note: /[가-힣]/.test(error?.message || "") ? error.message : "다시 시도", icon: "alert", tone: "yellow" });
    return false;
  }
}

function requestImportHistoryJson() {
  els.settingsImportJsonInput?.click();
}

async function handleImportHistoryJson() {
  const file = els.settingsImportJsonInput?.files?.[0];
  if (!file) return;

  try {
    const imported = await importArchiveJsonFile(file);
    await refreshHistoryRecordsFromDb();
    showToast({ title: "백업 파일 불러오기", note: `저장 기록 ${imported.length.toLocaleString("ko-KR")}개 추가`, icon: "up2", tone: "mint" });
    window.TripLog.features.settings.history.imported(imported);
  } catch (error) {
    showToast({ title: "불러오기 실패", note: /[가-힣]/.test(error?.message || "") ? error.message : "TripLOG 백업 파일 확인", icon: "alert", tone: "yellow" });
  } finally {
    if (els.settingsImportJsonInput) els.settingsImportJsonInput.value = "";
  }
}

async function clearAllHistoryRecords() {
  await clearArchiveRecords();
  historyRecords = [];
  saveHistoryRecords();
}

window.TripLog.register("features.history.store", {
  loadHistoryRecords,
  saveHistoryRecords,
  refreshHistoryRecordsFromDb,
  saveCurrentSnapshot,
  exportHistoryJson,
  requestImportHistoryJson,
  handleImportHistoryJson,
  clearAllHistoryRecords,
});
