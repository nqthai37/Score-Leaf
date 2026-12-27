"use client";
import { useEffect, useRef, useState } from "react";
import { inspectAudio, scoreResponse } from "@/lib/productive/score";
import styles from "./local-grade.module.css";

type Prompt = Parameters<typeof scoreResponse>[0];
type Result = ReturnType<typeof scoreResponse>;
type Entry = { at: number; total: number };
const unavailable =
  "Speech recognition is unavailable. Retry on a stable connection or type what you said below.";

async function decode(clip: Blob) {
  const context = new OfflineAudioContext(1, 1, 16000);
  const decoded = await context.decodeAudioData(await clip.arrayBuffer());
  const samples = decoded.getChannelData(0);
  inspectAudio(samples);
  return samples;
}

export function LocalGrade({
  owner,
  prompt,
  body,
  clip,
  locked,
}: {
  owner: string;
  prompt: Prompt;
  body: string;
  clip: Blob | null;
  locked: boolean;
}) {
  const speech = prompt.skill === "speaking";
  const key = "scoreleaf:checks:v1:" + owner + ":" + prompt.id;
  const [history, setHistory] = useState<Entry[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [manual, setManual] = useState(false);
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(true);
  const version = useRef(0);
  const worker = useRef<Worker | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  const last = useRef("");
  useEffect(() => {
    try {
      const entries = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(entries))
        setHistory(
          entries
            .filter((e) => Number.isFinite(e?.total) && Number.isFinite(e?.at))
            .slice(0, 10),
        );
    } catch {
      setSaved(false);
    }
  }, [key]);
  useEffect(() => {
    setError("");
    setResult(null);
    setStatus("");
    setManual(false);
    setText("");
    return () => {
      version.current++;
      worker.current?.terminate();
      window.clearTimeout(timeout.current);
    };
  }, [body, clip]);

  function grade(answer: string) {
    setError("");
    setStatus("");
    try {
      const value = scoreResponse(prompt, answer);
      setResult(value);
      if (last.current === answer) return;
      last.current = answer;
      const entries = [
        { at: Date.now(), total: value.total },
        ...history,
      ].slice(0, 10);
      setHistory(entries);
      try {
        localStorage.setItem(key, JSON.stringify(entries));
        setSaved(true);
      } catch {
        setSaved(false);
      }
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function checkRecording() {
    if (!clip || status) return;
    const current = ++version.current;
    setResult(null);
    setStatus("Checking recording…");
    setError("");
    setText("");
    setManual(false);
    function finish() {
      window.clearTimeout(timeout.current);
      worker.current?.terminate();
      worker.current = null;
    }
    function fallback() {
      if (current !== version.current) return;
      finish();
      setStatus("");
      setManual(true);
      setError(unavailable);
    }
    try {
      const samples = await decode(clip);
      if (current !== version.current) return;
      setStatus("Loading speech model…");
      const w = new Worker("/transcribe.js", { type: "module" });
      worker.current = w;
      timeout.current = window.setTimeout(fallback, 180000);
      w.onerror = fallback;
      w.onmessage = ({ data }) => {
        if (current !== version.current) return;
        if (data.status) {
          setStatus(data.status);
          return;
        }
        if (data.error) {
          fallback();
          return;
        }
        finish();
        setText(data.text);
        setManual(true);
        grade(data.text);
      };
      w.postMessage(samples);
    } catch (e) {
      if (current !== version.current) return;
      if (e instanceof Error && e.message.startsWith("Too little")) {
        setError(e.message);
        setStatus("");
      } else fallback();
    }
  }
  const previous = history[1];
  return (
    <section className={styles.box} aria-label="Practice scoring">
      <h3>Practice score</h3>
      <p>
        {speech
          ? "Whisper runs on your device. The first download is about 65 MB. Only the transcript is scored, excluding pronunciation and intonation."
          : "Get a quick check of task coverage, structure, grammar patterns and vocabulary."}
      </p>
      <button
        className="primary"
        type="button"
        disabled={locked || !!status || (speech ? !clip : !body.trim())}
        onClick={() => (speech ? void checkRecording() : grade(body))}
      >
        {status ? "Processing…" : speech ? "Score recording" : "Score writing"}
      </button>
      <span role="status">{status}</span>
      {manual && (
        <div>
          <label>
            Transcript · correct any recognition errors
            <textarea
              rows={4}
              maxLength={12000}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setResult(null);
                setError("");
              }}
            />
          </label>
          <button
            type="button"
            disabled={!text.trim() || locked}
            onClick={() => grade(text)}
          >
            Score transcript
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <div aria-live="polite">
          <div className={styles.summary}>
            <strong>{result.total}/100</strong>
            <span>
              {result.words} words
              {previous
                ? " · " +
                  (result.total > previous.total ? "+" : "") +
                  (result.total - previous.total) +
                  " vs. previous attempt"
                : ""}
            </span>
          </div>
          {result.tip && (
            <p>
              <strong>{result.tip}</strong> Each criterion is capped at{" "}
              {result.cap}/4 for this attempt.
            </p>
          )}
          {result.criteria.map((c) => (
            <div key={c.label} className={styles.item}>
              <b>
                {c.label} · {c.weight}%
              </b>
              <strong>{c.points}/4</strong>
              <progress aria-label={c.label} max={4} value={c.points} />
              <span>{c.note}</span>
            </div>
          ))}
        </div>
      )}
      <p>
        <small>
          Rule-based estimate for practice only. It checks wording and common
          patterns, can miss mistakes and is not an official TOEIC score.
        </small>
      </p>
      {history.length > 0 && (
        <details>
          <summary>Recent scores for this prompt ({history.length})</summary>
          <p>
            {saved
              ? "Up to 10 scores saved on this device."
              : "Storage unavailable. Scores are temporary."}
          </p>
          {history.map((e) => (
            <div className={styles.summary} key={e.at}>
              <span>{new Date(e.at).toLocaleString("en")}</span>
              <b>{e.total}/100</b>
            </div>
          ))}
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem(key);
                setHistory([]);
                last.current = "";
              } catch {
                setError("Unable to clear history.");
              }
            }}
          >
            Clear score history
          </button>
        </details>
      )}
    </section>
  );
}
