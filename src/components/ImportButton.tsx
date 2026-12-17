import { useRef, useState } from 'react';
import { importFile, type ImportResult } from '../lib/api';

const summary = ({ months, readings, ignoredMeasures }: ImportResult) => {
  const added = `${months.added} ${months.added === 1 ? 'month' : 'months'} and ${readings.added} ${readings.added === 1 ? 'reading' : 'readings'}`;
  const skipped = months.skipped + readings.skipped;
  return (
    `Imported ${added}${skipped ? ` (${skipped} already here, left as they are)` : ''}.` +
    (ignoredMeasures ? ` ${ignoredMeasures} neck or shoulder values were left out: the app no longer tracks them.` : '')
  );
};

/** Brings in the file the old site exported. Goes away once everyone has moved over. */
export default function ImportButton({ onDone, onMessage }: { onDone: () => void; onMessage: (m: { ok: boolean; text: string }) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      onMessage({ ok: true, text: summary(await importFile(await file.text())) });
      onDone();
    } catch (err) {
      onMessage({ ok: false, text: err instanceof Error ? err.message : 'Something went wrong.' });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = ''; // so the same file can be chosen again
    }
  };

  return (
    <>
      <input ref={input} type="file" accept="application/json,.json" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button className="gr-button" data-variant="secondary" disabled={busy} onClick={() => input.current?.click()} title="Import the file exported from the old site">
        {busy ? 'Importing…' : 'Import'}
      </button>
    </>
  );
}
