import { describe, expect, it } from 'vitest';
import { buildExport } from './export';
import type { UserData } from './types';

const data: UserData = {
  months: { '2026-03': { weight: 80, height: 180, measures: { chest: 100, rArm: 35 } } },
  pressure: [{ id: 'a1', date: '2026-03-02', time: '08:30', systolic: 120, diastolic: 80, pulse: 62 }],
};

describe('buildExport', () => {
  it('carries every Month Entry and Reading under a versioned header', () => {
    expect(buildExport(data, new Date('2026-04-01T10:00:00Z'))).toEqual({
      app: 'physcal',
      version: 1,
      exportedAt: '2026-04-01T10:00:00.000Z',
      months: {
        '2026-03': { weight: 80, height: 180, measures: { chest: 100, rArm: 35 } },
      },
      pressure: [{ id: 'a1', date: '2026-03-02', time: '08:30', systolic: 120, diastolic: 80, pulse: 62 }],
    });
  });

  it('still produces a valid file for a User with no data', () => {
    const file = buildExport({ months: {}, pressure: [] }, new Date('2026-04-01T10:00:00Z'));
    expect(file).toMatchObject({ app: 'physcal', version: 1, months: {}, pressure: [] });
  });
});
