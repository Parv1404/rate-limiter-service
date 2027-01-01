import { useEffect, useRef, useState } from "react";
import { getAuthHeaders } from "./helpers.jsx";

const API_URL = import.meta.env.VITE_API_URL || "";

const EMPTY_FORM = { user_tier: "", refill_rate: "", burst_size: "" };

function TiersTab({ sessionOrg: propSessionOrg }) {
  const sessionOrg = propSessionOrg || localStorage.getItem("pulse_org") || "";

  const [activeOrg] = useState(sessionOrg);
  const [tiers, setTiers] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [editing, setEditing] = useState(null);
  const [loadState, setLoadState] = useState(sessionOrg ? "loading" : "no-org");
  const [saveState, setSaveState] = useState(null);
  const [saveMsg, setSaveMsg] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const saveTimerRef = useRef(null);

  async function fetchTiers() {
    if (!activeOrg) return;
    setLoadState("loading");
    try {
      const res = await fetch(`${API_URL}/api/admin/tiers`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error();
      setTiers(await res.json());
      setLoadState("ready");
    } catch {
      setLoadState("error");
    }
  }

  useEffect(() => {
    fetchTiers();
  }, []);

  function startEdit(tier) {
    setEditing({ user_tier: tier.user_tier });
    setForm({
      user_tier: tier.user_tier,
      refill_rate: String(tier.refill_rate),
      burst_size: String(tier.burst_size),
    });
    setSaveState(null);
  }

  function cancelEdit() {
    setEditing(null);
    setForm({ ...EMPTY_FORM });
    setSaveState(null);
  }

  function flashSave(ok, msg) {
    setSaveState(ok ? "success" : "error");
    setSaveMsg(msg);
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      setSaveState(null);
      setSaveMsg("");
    }, 3500);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const payload = {
      user_tier: form.user_tier.trim(),
      refill_rate: Number(form.refill_rate),
      burst_size: Number(form.burst_size),
    };
    if (!payload.user_tier) return;
    setSaveState("saving");
    try {
      const res = await fetch(`${API_URL}/api/admin/tiers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Save failed");
      await fetchTiers();
      setEditing(null);
      setForm({ ...EMPTY_FORM });
      flashSave(true, data.message || "Tier saved");
    } catch (err) {
      flashSave(false, err.message || "Could not save tier");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      const res = await fetch(
        `${API_URL}/api/admin/tiers/${encodeURIComponent(deleteTarget.user_tier)}`,
        {
          method: "DELETE",
          headers: getAuthHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      await fetchTiers();
      flashSave(true, data.message || "Tier deleted");
    } catch (err) {
      flashSave(false, err.message || "Could not delete tier");
    } finally {
      setDeleteTarget(null);
    }
  }

  const isNewTier = editing === null;

  if (loadState === "no-org") {
    return (
      <div className="tiers-empty" style={{ paddingTop: "72px" }}>
        <p>No organisation session found.</p>
        <p><a href="/signin" className="text-link">Sign in</a> to manage your org's tiers.</p>
      </div>
    );
  }

  return (
    <div className="tiers-layout">
      <div className="org-context-bar" style={{ gridColumn: "1 / -1" }}>
        <span className="org-active-pill">
          Organisation: <strong>{activeOrg}</strong>
        </span>
      </div>

      <section className="tiers-list-pane">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Client tiers</p>
            <h2>Configured tiers</h2>
          </div>
          <span className="client-count">{tiers.length} tier{tiers.length !== 1 ? "s" : ""}</span>
        </div>

        {loadState === "loading" && <p className="tiers-state-msg">Loading tiers…</p>}
        {loadState === "error" && (
          <p className="tiers-state-msg warning">
            Failed to load tiers.{" "}
            <button className="link-btn" onClick={fetchTiers}>Retry</button>
          </p>
        )}

        {loadState === "ready" && (
          tiers.length === 0 ? (
            <div className="tiers-empty">
              <p>No tiers configured for <strong>{activeOrg}</strong> yet.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tier</th>
                    <th>Refill rate <span className="th-unit">(tok/s)</span></th>
                    <th>Burst size <span className="th-unit">(tok)</span></th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {tiers.map((tier) => {
                    const rowKey = `${tier.org_name}::${tier.user_tier}`;
                    const isEditingRow = editing?.user_tier === tier.user_tier;
                    return (
                      <tr key={rowKey} className={isEditingRow ? "row-editing" : ""}>
                        <td>
                          <span className="tier-badge">{tier.user_tier.slice(0, 1).toUpperCase()}</span>
                          <strong>{tier.user_tier}</strong>
                        </td>
                        <td><span className="rate-value">{tier.refill_rate}</span></td>
                        <td><span className="rate-value">{tier.burst_size}</span></td>
                        <td className="tier-actions">
                          <button
                            className="action-btn edit"
                            onClick={() => startEdit(tier)}
                            aria-label={`Edit ${tier.user_tier}`}
                          >
                            Edit
                          </button>
                          <button
                            className="action-btn del"
                            onClick={() => setDeleteTarget({ user_tier: tier.user_tier })}
                            aria-label={`Delete ${tier.user_tier}`}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {saveState && (
          <div className={`tier-toast ${saveState}`} role="status">
            {saveState === "success" && "✓ "}
            {saveState === "error" && "✕ "}
            {saveMsg}
          </div>
        )}
      </section>

      <aside className="tier-form-pane">
        <div className="section-heading">
          <div>
            <p className="eyebrow">
              {isNewTier ? "New tier" : `Editing · ${editing?.user_tier}`}
            </p>
            <h2>{isNewTier ? "Add tier" : "Update tier"}</h2>
          </div>
          {!isNewTier && (
            <button className="link-btn" onClick={cancelEdit}>Cancel</button>
          )}
        </div>

        <form className="tier-form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>Tier name</span>
            <input
              type="text"
              placeholder="e.g. free, pro, enterprise"
              value={form.user_tier}
              onChange={(e) => setForm((f) => ({ ...f, user_tier: e.target.value }))}
              readOnly={!isNewTier}
              required
            />
          </label>

          <label className="field">
            <span>Refill rate() <span className="field-unit">(tokens / second)</span></span>
            <input
              type="number"
              min="0.000001"
              step="any"
              placeholder="e.g. 0.08333"
              value={form.refill_rate}
              onChange={(e) => setForm((f) => ({ ...f, refill_rate: e.target.value }))}
              required
            />
          </label>

          <label className="field">
            <span>Burst size <span className="field-unit">(max tokens)</span></span>
            <input
              type="number"
              min="1"
              step="1"
              placeholder="e.g. 50"
              value={form.burst_size}
              onChange={(e) => setForm((f) => ({ ...f, burst_size: e.target.value }))}
              required
            />
          </label>

          <div className="tier-form-hint">
            <p><strong>Refill rate</strong> — tokens added per second while below capacity.</p>
            <p><strong>Burst size</strong> — peak token capacity; clients can burst up to this many requests before being throttled.</p>
          </div>

          <button
            className="button auth-submit tier-submit"
            type="submit"
            disabled={saveState === "saving"}
          >
            {saveState === "saving" ? "Saving…" : isNewTier ? "Create tier" : "Save changes"}
          </button>
        </form>
      </aside>

      {deleteTarget && (
        <div className="confirm-overlay" role="dialog" aria-modal="true">
          <div className="confirm-box">
            <p className="eyebrow">Confirm delete</p>
            <h2>Remove "{deleteTarget.user_tier}"?</h2>
            <p className="confirm-body">
              This will permanently delete the <strong>{deleteTarget.user_tier}</strong> tier.
              Clients using this tier will receive 404 errors until a new config is provided.
            </p>
            <div className="confirm-actions">
              <button className="button button-small tier-del-confirm" onClick={confirmDelete}>
                Yes, delete
              </button>
              <button className="button button-small button-ghost" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TiersTab;
