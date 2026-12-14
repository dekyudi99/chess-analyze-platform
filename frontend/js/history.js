(function () {
  const HISTORY_STORAGE_KEY = "chess_studio_history_v1";

  function loadSavedHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_error) {
      return [];
    }
  }

  function persistSavedHistory(items) {
    let list = items.slice(0, 8);
    while (list.length > 0) {
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list));
        return list;
      } catch (_error) {
        list = list.slice(0, list.length - 1);
      }
    }
    return [];
  }

  window.ChessHistory = { loadSavedHistory, persistSavedHistory };
})();
