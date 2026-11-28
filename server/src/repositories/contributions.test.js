import { describe, expect, it, vi } from 'vitest';
import { createContributionRepository, toContribution } from './contributions.js';

function fakeDb(...results) {
  const query = vi.fn();
  results.forEach((r) => {
    if (r instanceof Error) query.mockRejectedValueOnce(r);
    else query.mockResolvedValueOnce({ rows: [], rowCount: 0, ...r });
  });
  return { query };
}

const sqlOf = (db, call = 0) => db.query.mock.calls[call][0];

const paramsOf = (db, call = 0) => db.query.mock.calls[call][1];

describe('contribution repository', () => {
  it('normalises dates', () => {
    expect(toContribution({ id: 'x', day: new Date('2026-11-22T00:00:00Z'), label: 'l', source: 'ai' })).toEqual({
      id: 'x',
      day: '2026-11-22',
      label: 'l',
      source: 'ai',
      impact: null,
    });
  });

  it('lists a date range for the user', async () => {
    const db = fakeDb({ rows: [{ id: 'x', day: '2026-11-22', label: 'Metro', source: 'ai', impact: 'i' }] });
    const list = await createContributionRepository(db).listRange('u1', '2026-11-01', '2026-11-30');
    expect(list[0].label).toBe('Metro');
    expect(paramsOf(db)).toEqual(['u1', '2026-11-01', '2026-11-30']);
  });

  it('replaces a day atomically with delete + upsert in one statement', async () => {
    const db = fakeDb({ rows: [{ id: 'x', day: '2026-11-22', label: 'Metro', source: 'ai', impact: null }] });
    await createContributionRepository(db).replaceDay('u1', '2026-11-22', [
      { label: 'Metro', source: 'ai' },
      { label: 'Compost', source: 'custom', impact: 'less smoke' },
    ]);
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(sqlOf(db)).toMatch(/DELETE FROM contributions[\s\S]*ON CONFLICT/);
    const [, , payload, labels] = paramsOf(db);
    expect(JSON.parse(payload)).toEqual([
      { label: 'Metro', source: 'ai', impact: null },
      { label: 'Compost', source: 'custom', impact: 'less smoke' },
    ]);
    expect(labels).toEqual(['Metro', 'Compost']);
  });
});
