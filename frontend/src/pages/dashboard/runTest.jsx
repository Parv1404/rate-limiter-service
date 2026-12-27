import { useState } from "react";
const API_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

const MAX_ROUNDS = 10;
const MAX_REQUESTS = 50;
const MAX_DELAY_SECONDS = 60;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function RunTest() {
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [roundsInput, setRoundsInput] = useState("10");
  const [delayInput, setDelayInput] = useState("7");
  const [requestsInput, setRequestsInput] = useState("50");
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const rounds = Number(roundsInput);
  const delaySeconds = Number(delayInput);
  const requestCount = Number(requestsInput);
  const configIsValid =
    Number.isInteger(rounds) && rounds >= 1 && rounds <= MAX_ROUNDS &&
    Number.isInteger(delaySeconds) && delaySeconds >= 1 && delaySeconds <= MAX_DELAY_SECONDS &&
    Number.isInteger(requestCount) && requestCount >= 1 && requestCount <= MAX_REQUESTS;

  async function handleRunTest() {
    const apiKey = apiKeyInput.trim();

    if (!apiKey) {
      setMessage("Enter your API key to run the test.");
      setMessageType("error");
      return;
    }

    if (!configIsValid) {
      setMessage("Use 1–10 rounds, a 1–60 second interval, and 1–50 requests per round.");
      setMessageType("error");
      return;
    }

    setRunning(true);
    setMessage("");
    setMessageType("");

    try {
      const totals = { allowed: 0, denied: 0, errored: 0 };

      for (let round = 1; round <= rounds; round++) {
        setMessage(`Running round ${round} of ${rounds}...`);
        setMessageType("progress");

        const results = await Promise.allSettled(
          Array.from({ length: requestCount }, () =>
            fetch(`${API_URL}/api/limiter`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-api-key": apiKey,
              },
              body: JSON.stringify({
                client_key: "demo_user",
                client_tier: "free",
              }),
            }).then(async (response) => ({
              status: response.status,
              body: await response.text(),
            }))
          )
        );

        const result = results.reduce(
          (summary, outcome) => {
            if (outcome.status === "rejected") {
              summary.errored++;
            } else if (outcome.value.status === 200 && outcome.value.body === "ALLOW") {
              summary.allowed++;
            } else if (outcome.value.status === 429 && outcome.value.body === "DENY") {
              summary.denied++;
            } else {
              summary.errored++;
            }
            return summary;
          },
          { allowed: 0, denied: 0, errored: 0 }
        );

        totals.allowed += result.allowed;
        totals.denied += result.denied;
        totals.errored += result.errored;
        setMessage(
          `Round ${round}/${rounds}: ${result.allowed} allowed, ${result.denied} denied, ${result.errored} errors.`
        );
        setMessageType("progress");

        if (round < rounds) await sleep(delaySeconds * 1000);
      }

      setMessage(
        `Demo complete: ${totals.allowed} allowed, ${totals.denied} denied, ${totals.errored} errors.`
      );
      setMessageType(totals.errored ? "error" : "success");
    } catch (error) {
      setMessage(error.message || "Could not run the test.");
      setMessageType("error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="test-panel" aria-labelledby="test-panel-title">
      <div className="test-panel-heading">
        <div>
          <p className="eyebrow">Demo tool</p>
          <h2 id="test-panel-title">Send test traffic</h2>
          <p className="test-description">Configure request bursts and watch the live metrics update.</p>
        </div>
        <span className="test-count">Demo traffic</span>
      </div>

      <div className="test-controls">
        <div className="test-key-field">
          <label htmlFor="test-api-key">API key</label>
          <input
            id="test-api-key"
            className="test-api-input"
            type="password"
            autoComplete="off"
            value={apiKeyInput}
            onChange={(event) => setApiKeyInput(event.target.value)}
            placeholder="Paste your API key"
            disabled={running}
          />
          <span className="test-key-note">Used for this run only; never saved in your browser.</span>
        </div>
        <div className="test-number-field">
          <label htmlFor="test-rounds">Rounds</label>
          <input
            id="test-rounds"
            className="test-api-input"
            type="number"
            min="1"
            max={MAX_ROUNDS}
            step="1"
            value={roundsInput}
            onChange={(event) => setRoundsInput(event.target.value)}
            disabled={running}
          />
        </div>
        <div className="test-number-field">
          <label htmlFor="test-delay">Interval (seconds)</label>
          <input
            id="test-delay"
            className="test-api-input"
            type="number"
            min="1"
            max={MAX_DELAY_SECONDS}
            step="1"
            value={delayInput}
            onChange={(event) => setDelayInput(event.target.value)}
            disabled={running}
          />
        </div>
        <div className="test-number-field">
          <label htmlFor="test-requests">Requests / round</label>
          <input
            id="test-requests"
            className="test-api-input"
            type="number"
            min="1"
            max={MAX_REQUESTS}
            step="1"
            value={requestsInput}
            onChange={(event) => setRequestsInput(event.target.value)}
            disabled={running}
          />
        </div>
        <button
          className="button test-run-button"
          type="button"
          onClick={handleRunTest}
          disabled={running || !apiKeyInput.trim() || !configIsValid}
          aria-busy={running}
        >
          {running ? "Sending requests..." : "Run Test"}
        </button>
      </div>

      <div className="test-panel-footer">
        <span className="test-limits">Rounds: 1–10 · interval: 1–60s · requests/round: 1–50</span>
        {message && (
          <span className={`test-status ${messageType}`} role={messageType === "error" ? "alert" : "status"}>
            {message}
          </span>
        )}
      </div>
    </section>
  );
}

export default RunTest;

