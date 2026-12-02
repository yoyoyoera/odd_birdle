import { beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => {
  const hashes = new Map<string, Map<string, string>>();
  const distinguish = vi.fn(async () => {});
  const edit = vi.fn(async () => {});
  return {
    hashes, distinguish, edit,
    submit: vi.fn(async () => ({ id: 't1_pin', distinguish })),
    redis: {
      hGet: vi.fn(async (key: string, field: string) => hashes.get(key)?.get(field)),
      hGetAll: vi.fn(async () => ({})),
      hSetNX: vi.fn(async (key: string, field: string, value: string) => {
        const hash = hashes.get(key) ?? new Map<string, string>();
        hashes.set(key, hash);
        if (hash.has(field)) return 0;
        hash.set(field, value);
        return 1;
      }),
      hSet: vi.fn(async (key: string, fields: Record<string, string>) => {
        const hash = hashes.get(key) ?? new Map<string, string>();
        hashes.set(key, hash);
        for (const [f, v] of Object.entries(fields)) hash.set(f, v);
        return 1;
      }),
      hDel: vi.fn(async (key: string, fields: string[]) => { for (const f of fields) hashes.get(key)?.delete(f); return fields.length; }),
      expire: vi.fn(async () => {})
    }
  };
});
vi.mock('@devvit/web/server', () => ({
  redis: fixture.redis,
  reddit: { submitComment: fixture.submit, getCommentById: vi.fn(async () => ({ edit: fixture.edit })) }
}));

import { ensurePinned, pinnedText, refreshPinned } from './pinned';

beforeEach(() => { fixture.hashes.clear(); vi.clearAllMocks(); fixture.submit.mockImplementation(async () => ({ id: 't1_pin', distinguish: fixture.distinguish })); });

describe('the pinned results comment', () => {
  it('is made once per post by the app and pinned, however many ask at the same time', async () => {
    const ids = await Promise.all([ensurePinned('t3_a', '2026-12-02'), ensurePinned('t3_a', '2026-12-02'), ensurePinned('t3_a', '2026-12-02')]);
    expect(ids).toEqual(['t1_pin', 't1_pin', 't1_pin']);
    expect(fixture.submit).toHaveBeenCalledTimes(1);
    expect(fixture.submit).toHaveBeenCalledWith(expect.objectContaining({ id: 't3_a', runAs: 'APP' }));
    expect(fixture.distinguish).toHaveBeenCalledWith(true);
    expect(await ensurePinned('t3_a')).toBe('t1_pin');
    expect(fixture.submit).toHaveBeenCalledTimes(1);
  });

  it('a different post gets its own', async () => {
    await ensurePinned('t3_a');
    await ensurePinned('t3_b');
    expect(fixture.submit).toHaveBeenCalledTimes(2);
  });

  it('gives the place back when the comment cannot be made', async () => {
    fixture.submit.mockImplementationOnce(async () => { throw new Error('down'); });
    expect(await ensurePinned('t3_a')).toBeUndefined();
    expect(await ensurePinned('t3_a')).toBe('t1_pin');
  });

  it('still counts when sticky fails', async () => {
    fixture.distinguish.mockImplementationOnce(async () => { throw new Error('not a mod'); });
    expect(await ensurePinned('t3_a')).toBe('t1_pin');
  });

  it('takes over a place left pending too long', async () => {
    fixture.hashes.set('pinned:v1:comments', new Map([['t3_a', `pending:${Date.now() - 60_000}`]]));
    expect(await ensurePinned('t3_a')).toBe('t1_pin');
  });

  it('lists the first five in the text', () => {
    expect(pinnedText('2026-12-02', [{ rank: 1, name: 'ann', seconds: 43.3 }])).toContain('1. u/ann · 43.3s');
    expect(pinnedText('2026-12-02')).toContain('nobody yet');
    expect(pinnedText()).not.toContain('First to clear');
  });

  it('does not touch the comment when there is none to edit', async () => {
    await refreshPinned('t3_zzz', '2026-12-02');
    expect(fixture.edit).not.toHaveBeenCalled();
  });
});
