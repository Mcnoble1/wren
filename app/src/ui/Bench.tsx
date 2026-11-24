import { useState } from 'react';
import { run, STRATEGY_TEXT, toMarkdown, type BenchScores, type Strategy } from '../bench/answerBench';
import type { DeviceStatus, Engine } from '../engine/types';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Runs the labelled answer set through rules, Gemini Nano, the cloud and Wren's hybrid. */
export function BenchCard({ engine, device }: { engine: Engine; device: DeviceStatus }) {
  const [rows, setRows] = useState<{ strategy: Strategy; s: BenchScores }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const judge = engine.judgeForBench?.bind(engine);
  const nano = device === 'available';

  const start = async () => {
    const plan: Strategy[] = ['rules', ...(nano ? (['wren', 'nano'] as Strategy[]) : []), ...(navigator.onLine ? (['cloud'] as Strategy[]) : [])];
    const out: { strategy: Strategy; s: BenchScores }[] = [];
    setRows([]);
    for (const strategy of plan) {
      const where = strategy === 'cloud' ? 'cloud' : 'device';
      const s = await run(strategy, judge ? (c) => judge(c.page, c.q, c.item.answer, where) : null, (d, t) => setBusy(`${STRATEGY_TEXT[strategy]}: ${d} / ${t}`));
      out.push({ strategy, s });
      setRows([...out]);
    }
    setBusy(null);
  };

  return (
    <div className="card wide">
      <h3>How accurate is Wren?</h3>
      <p className="muted">
        Checks 102 hand-labelled answers to the built-in books (made-up answers, not children's) four ways: rules only, Gemini Nano alone, Gemini in the cloud alone, and
        Wren's mix. Takes a few minutes.
      </p>
      {!judge && <p className="note">Connect Firebase to compare Gemini Nano and the cloud. Rules only for now.</p>}
      {judge && !nano && <p className="note">Gemini Nano isn't ready on this computer, so only the rules and the cloud will run.</p>}
      <div className="row-btns">
        <button className="btn btn-primary" onClick={() => void start()} disabled={busy !== null}>
          {busy ? 'Running…' : rows.length ? 'Run again' : 'Run the accuracy check'}
        </button>
        {rows.length > 0 && !busy && (
          <button
            className="btn btn-ghost"
            onClick={() => {
              void navigator.clipboard.writeText(toMarkdown(rows)).then(() => setCopied(true));
            }}
          >
            {copied ? 'Copied' : 'Copy results'}
          </button>
        )}
      </div>
      {busy && <p className="muted small">{busy}</p>}
      {rows.length > 0 && (
        <div className="table-card">
          <table className="records">
            <thead>
              <tr>
                <th>Method</th>
                <th>Judged correctly</th>
                <th title="The worst mistake: a child is told a wrong answer is right">Wrong answers accepted</th>
                <th>Right answers rejected</th>
                <th>Model calls</th>
                <th>Median time</th>
                <th>Failed calls</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ strategy, s }) => (
                <tr key={strategy}>
                  <td>
                    <b>{STRATEGY_TEXT[strategy]}</b>
                  </td>
                  <td>{pct(s.accuracy)}</td>
                  <td>{pct(s.falseAccept)}</td>
                  <td>{pct(s.falseReject)}</td>
                  <td>{pct(s.modelShare)}</td>
                  <td>{s.medianMs < 1 ? '<1 ms' : `${(s.medianMs / 1000).toFixed(1)} s`}</td>
                  <td className={s.errors ? 'warn-text' : ''} title={s.firstError}>
                    {s.errors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
