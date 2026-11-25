import { CloseButton, useEscape } from './Modal';
import { JOBS, POLICY, routeLabel, type Job } from '../core/policy';
import type { SpeechMode, DeviceSpeech } from '../engine/speech';
import type { DeviceStatus, Where } from '../engine/types';

export interface LogEntry {
  id: number;
  job: Job;
  where: Where;
  ms: number;
  at: number;
  sent?: string;
  note?: string;
}

const WHERE_TEXT: Record<Where, string> = {
  on_device: 'Gemini Nano · on this device',
  in_cloud: 'Gemini · in the cloud',
  code_on_device: 'Code · on this device',
  built_in: 'From the book',
};

export function WhereBadge({ where, ms }: { where: Where; ms?: number }) {
  return (
    <span className={`where where-${where}`}>
      <WhereIcon where={where} />
      {WHERE_TEXT[where]}
      {ms !== undefined && ms > 0 && <span className="ms">{ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`}</span>}
    </span>
  );
}

export function WhereIcon({ where }: { where: Where }) {
  if (where === 'in_cloud')
    return (
      <svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true">
        <path d="M4 11 A3.5 3.5 0 0 1 4 4 A4.5 4.5 0 0 1 12.5 4.5 A3.2 3.2 0 0 1 12.5 11Z" fill="currentColor" />
      </svg>
    );
  if (where === 'built_in')
    return (
      <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
        <path d="M1 1.5 L7 3 L13 1.5 L13 10.5 L7 12 L1 10.5Z" fill="currentColor" />
      </svg>
    );
  return (
    <svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true">
      <rect x="1" y="1" width="12" height="8" rx="1.5" fill="currentColor" />
      <rect x="0" y="10" width="14" height="2" rx="1" fill="currentColor" />
    </svg>
  );
}

export function StatusBar(props: {
  device: DeviceStatus;
  progress: number | null;
  onGetNano: () => void;
  speech: SpeechMode;
  deviceSpeech: DeviceSpeech;
  onInstallSpeech: () => void;
  online: boolean;
  demo: boolean;
}) {
  const { device, progress, speech, deviceSpeech, online, demo } = props;
  return (
    <div className="status" role="status">
      {demo && <span className="chip chip-demo" title="No Firebase project is configured, so Gemini is simulated. Everything else is real.">Demo mode</span>}
      <span className={`chip ${device === 'available' ? 'chip-ok' : 'chip-off'}`}>
        <WhereIcon where="on_device" />
        {device === 'available' ? 'Gemini Nano ready' : progress !== null ? `Getting Nano ${Math.round(progress * 100)}%` : device === 'unavailable' ? 'No Gemini Nano here' : 'Gemini Nano not downloaded'}
        {(device === 'downloadable' || device === 'downloading') && progress === null && (
          <button className="chip-btn" onClick={props.onGetNano}>
            Get it
          </button>
        )}
      </span>
      <span className={`chip ${speech === 'device' ? 'chip-ok' : speech === 'cloud' ? 'chip-warn' : 'chip-off'}`}>
        <MicIcon size={12} />
        {speech === 'device' ? 'Listening on this device' : speech === 'cloud' ? 'Listening via cloud' : 'Pretend reader'}
        {speech !== 'device' && deviceSpeech === 'downloadable' && (
          <button className="chip-btn" onClick={props.onInstallSpeech}>
            Install
          </button>
        )}
      </span>
      <span className={`chip ${online ? 'chip-ok' : 'chip-warn'}`}>
        <span className={`dot ${online ? 'on' : 'off'}`} />
        {online ? 'Online' : 'Offline'}
      </span>
    </div>
  );
}

export function MicIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="2" width="8" height="13" rx="4" fill="currentColor" />
      <path d="M5 11 a7 7 0 0 0 14 0 M12 18 v4 M8 22 h8" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function SpeakerIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9 h4 l5 -4 v14 l-5 -4 h-4Z" fill="currentColor" />
      <path d="M16 8 q3 4 0 8 M19 5 q5 7 0 14" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const ROUTE_CLASS: Record<string, string> = {
  PREFER_ON_DEVICE: 'r-device',
  ONLY_ON_DEVICE: 'r-only',
  SPEECH_ON_DEVICE: 'r-only',
  RULES_ON_DEVICE: 'r-only',
  PREFER_IN_CLOUD: 'r-cloud',
  ONLY_IN_CLOUD: 'r-cloud',
};

export function HowItWorks({ log, onClose }: { log: LogEntry[]; onClose: () => void }) {
  const counts = log.reduce(
    (c, e) => {
      if (e.where === 'in_cloud') c.cloud += 1;
      else c.device += 1;
      return c;
    },
    { device: 0, cloud: 0 },
  );
  useEscape(onClose);
  return (
    <div className="drawer-wrap" role="dialog" aria-modal="true" aria-label="How Wren works" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>How Wren works</h2>
          <CloseButton onClick={onClose} />
        </header>
        <p className="lede">
          Listening to a child read means many small, quick, private jobs. Those stay on this computer with <b>Gemini Nano</b>. Writing and drawing new books is a big, occasional job, so it goes to <b>Gemini in the cloud</b>, and the
          child's name never goes with it.
        </p>
        <table className="policy">
          <thead>
            <tr>
              <th>Job</th>
              <th>Runs</th>
              <th>Why</th>
            </tr>
          </thead>
          <tbody>
            {JOBS.map((j) => {
              const p = POLICY[j];
              return (
                <tr key={j}>
                  <td>
                    <b>{p.label}</b>
                    <small>{p.data}</small>
                  </td>
                  <td>
                    <span className={`route ${ROUTE_CLASS[p.route]}`}>{routeLabel(p.route)}</span>
                    <small>Otherwise: {p.fallback}</small>
                  </td>
                  <td>{p.why}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <h3>
          What ran where, this session{' '}
          <span className="tally">
            {counts.device} on this device · {counts.cloud} in the cloud · children's words sent to the cloud: <b>0</b>
          </span>
        </h3>
        {log.length === 0 ? (
          <p className="muted">Nothing yet. Read a page, tap a word or make a story.</p>
        ) : (
          <ol className="log">
            {log.map((e) => (
              <li key={e.id}>
                <span className="t">{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                <span className="j">{POLICY[e.job].label}</span>
                <WhereBadge where={e.where} ms={e.ms} />
                {e.sent && <span className="sent">sent: {e.sent}</span>}
                {e.note && <span className="sent">{e.note}</span>}
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}
