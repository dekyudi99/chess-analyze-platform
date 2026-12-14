(function () {
  async function postJson(path, body, options = {}) {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      body: JSON.stringify(body),
      signal: options.signal,
    });
    if (!response.ok) {
      let detail = `Permintaan gagal (${response.status})`;
      try {
        const payload = await response.json();
        detail = payload.detail || detail;
      } catch (_error) {}
      throw new Error(detail);
    }
    return response.json();
  }

  async function getJson(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Permintaan gagal (${response.status})`);
    return response.json();
  }

  window.ChessApi = { postJson, getJson };
})();
