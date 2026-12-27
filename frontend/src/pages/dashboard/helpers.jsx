export const emptyMetrics = {
  generatedAt: null,
  totals: { requests: 0, allowed: 0, denied: 0 },
  clients: [],
};

export function formatRate(value) {
  return value < 10 ? value.toFixed(1) : Math.round(value).toLocaleString();
}

export function formatNumber(value) {
  return value.toLocaleString();
}

export function getAuthHeaders() {
  const token = localStorage.getItem("pulse_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function clearSession() {
  localStorage.removeItem("pulse_token");
  localStorage.removeItem("pulse_org");
  sessionStorage.removeItem("pulse_api_key");
}
