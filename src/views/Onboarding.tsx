import { useState } from 'react';
import { actions } from '../lib/store';
import { isIOS, isStandalone } from '../lib/notify';
import { Icon } from '../components/ui';
import { ShinyText } from '../components/bits';

export function InstallSteps() {
  const ios = isIOS();
  return (
    <ol className="install-steps">
      {ios ? (
        <>
          <li>
            <span>
              Open this page in <b>Safari</b>.
            </span>
          </li>
          <li>
            <span>
              Tap <b>Share</b> <Icon name="share" size={15} /> in the toolbar.
            </span>
          </li>
          <li>
            <span>
              Scroll and choose <b>Add to Home Screen</b>, then <b>Add</b>.
            </span>
          </li>
          <li>
            <span>
              Open <b>Commit</b> from your Home Screen and enable notifications in Settings.
            </span>
          </li>
        </>
      ) : (
        <>
          <li>
            <span>
              Open your browser menu (<b>⋮</b> or <b>Share</b>).
            </span>
          </li>
          <li>
            <span>
              Choose <b>Install app</b> or <b>Add to Home Screen</b>.
            </span>
          </li>
          <li>
            <span>Launch it from your Home Screen.</span>
          </li>
        </>
      )}
    </ol>
  );
}

export function Onboarding({ close, onAdd }: { close: () => void; onAdd: () => void }) {
  const [step, setStep] = useState(0);
  const standalone = isStandalone();

  const finish = () => {
    actions.setOnboarded();
    close();
  };

  return (
    <div className="col" style={{ gap: 18 }}>
      {step === 0 && (
        <>
          <div>
            <div className="eyebrow">
              <ShinyText>Welcome to Commit</ShinyText>
            </div>
            <h2 className="h1" style={{ fontSize: 30, marginTop: 6 }}>
              Promise the hours. Then keep them.
            </h2>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            List what you commit time to each week — <i>“Personal interest: 9 h”</i> — and Commit turns it into a plan for today
            that adapts as the week unfolds.
          </p>
          <div className="col" style={{ gap: 10 }}>
            {[
              ['bolt', 'Adaptive daily targets', 'Based on the free time you really have each day — not a flat ÷ 7.'],
              ['clock', 'One-tap focus timer', 'Or log time you already spent.'],
              ['note', 'A workspace per task', 'Notes and a checklist of what specifically to do.'],
              ['bell', 'Early warnings', 'Know mid-week if the week no longer fits — while you can still fix it.'],
            ].map(([icon, t, b]) => (
              <div key={t} className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    display: 'grid',
                    placeItems: 'center',
                    background: 'rgba(139,123,255,.16)',
                    color: 'var(--accent-2)',
                    flex: 'none',
                  }}
                >
                  <Icon name={icon} size={18} />
                </span>
                <div>
                  <div style={{ fontWeight: 600 }}>{t}</div>
                  <div className="muted small">{b}</div>
                </div>
              </div>
            ))}
          </div>
          <button className="btn primary block" onClick={() => setStep(standalone ? 2 : 1)}>
            Continue
          </button>
        </>
      )}

      {step === 1 && (
        <>
          <div>
            <div className="eyebrow">Step 2</div>
            <h2 className="h2" style={{ marginTop: 6 }}>
              Put it on your Home Screen
            </h2>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Installed, Commit opens full-screen, works offline, can send notifications and shows how many hours are left today
            on its icon.
          </p>
          <InstallSteps />
          <button className="btn primary block" onClick={() => setStep(2)}>
            Done — next
          </button>
          <button className="btn ghost block" onClick={() => setStep(2)}>
            Later
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <div>
            <div className="eyebrow">Last step</div>
            <h2 className="h2" style={{ marginTop: 6 }}>
              Add your commitments
            </h2>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Tip: set your free hours per weekday in <b>Settings</b> so the plan fits your real days. Defaults assume ~9.5 h on
            weekdays and more on weekends (70 h total).
          </p>
          <button
            className="btn primary block"
            onClick={() => {
              finish();
              setTimeout(onAdd, 450);
            }}
          >
            <Icon name="plus" size={18} /> Add my first commitment
          </button>
          <button
            className="btn block"
            onClick={() => {
              actions.loadSample();
              finish();
            }}
          >
            Explore with a sample 68 h week
          </button>
        </>
      )}
    </div>
  );
}
