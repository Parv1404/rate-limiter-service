import { useEffect, useState } from "react";
import { getAuthHeaders } from "./helpers.jsx";

const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

function ApiKeyTab({ sessionOrg }) {
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem("pulse_api_key"));
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    sessionStorage.removeItem("pulse_api_key");
  }, []);

  async function handleGenerate() {
    setGenerating(true);
    setError("");
    setApiKey(null);
    setCopied(false);
    try {
      const res = await fetch(`${API_URL}/api/admin/api-key`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to generate API key");
      setApiKey(data.api_key);
    } catch (err) {
      setError(err.message || "Could not generate API key");
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    if (!apiKey) return;
    try {
      await navigator.clipboard.writeText(apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard");
    }
  }

  if (!sessionOrg) {
    return (
      <div className="tiers-empty" style={{ paddingTop: "72px" }}>
        <p>No organisation session found.</p>
        <p><a href="/signin" className="text-link">Sign in</a> to manage your API key.</p>
      </div>
    );
  }

  return (
    <div className="api-key-page">
      <div className="org-context-bar">
        <span className="org-active-pill">
          Organisation: <strong>{sessionOrg}</strong>
        </span>
      </div>

      <section className="api-key-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Limiter access</p>
            <h2>API Key</h2>
          </div>
        </div>

        <p className="api-key-description">
          Your API key authenticates requests to <code>POST /api/limiter</code> via the{" "}
          <code>x-api-key</code> header. Generating a new key immediately invalidates the previous one.
          The key is shown <strong>only once</strong> — copy it now.
        </p>

        {apiKey && (
          <div className="api-key-reveal">
            <p className="eyebrow">Your new API key</p>
            <div className="api-key-row">
              <code className="api-key-code">{apiKey}</code>
              <button
                className="button button-small"
                onClick={handleCopy}
                type="button"
              >
                {copied ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <p className="api-key-warning">
              This key is shown only once. Store it somewhere secure.
            </p>
          </div>
        )}

        {error && (
          <p className="auth-status error api-key-error" role="alert">
            {error}
          </p>
        )}

        <button
          className="button api-key-generate"
          onClick={handleGenerate}
          disabled={generating}
          type="button"
        >
          {generating ? "Generating…" : apiKey ? "Regenerate API key" : "Generate API key"}
        </button>
      </section>
    </div>
  );
}

export default ApiKeyTab;
