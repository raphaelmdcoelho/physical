import type { UserData } from './types';

/** File a User downloads to carry their data to the new site. `version` changes if this shape does. */
export const buildExport = (data: UserData, exportedAt: Date) => ({
  app: 'physcal' as const,
  version: 1 as const,
  exportedAt: exportedAt.toISOString(),
  months: data.months,
  pressure: data.pressure,
});

export function downloadExport(data: UserData, now = new Date()) {
  const blob = new Blob([JSON.stringify(buildExport(data, now), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `physcal-export-${now.toLocaleDateString('en-CA')}.json`; // en-CA = local YYYY-MM-DD
  document.body.append(a); // Firefox and Safari ignore clicks on detached links
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // revoking at once can cancel the download
}
