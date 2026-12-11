import { buildDayMap, computeStreak, mergePair, type DayMap } from '../streak';

const T = '2026-12-11';

describe('computeStreak', () => {
  it('is zero with no activity', () => {
    expect(computeStreak({}, T)).toEqual({ days: 0, trained: 0, todayDone: false, atRisk: false, since: null });
  });

  it('counts consecutive training days ending today', () => {
    const m: DayMap = { '2026-12-09': 'train', '2026-12-10': 'train', '2026-12-11': 'train' };
    expect(computeStreak(m, T)).toMatchObject({ days: 3, trained: 3, todayDone: true, atRisk: false, since: '2026-12-09' });
  });

  it('keeps the run alive from yesterday while today is still open', () => {
    const m: DayMap = { '2026-12-09': 'train', '2026-12-10': 'train' };
    expect(computeStreak(m, T)).toMatchObject({ days: 2, todayDone: false, atRisk: true });
  });

  it('breaks after a full day with nothing', () => {
    const m: DayMap = { '2026-12-08': 'train', '2026-12-09': 'train' };
    expect(computeStreak(m, T).days).toBe(0);
  });

  it('planned rest keeps the streak and counts as a day, but not as training', () => {
    const m: DayMap = { '2026-12-08': 'train', '2026-12-09': 'rest', '2026-12-10': 'train', '2026-12-11': 'rest' };
    expect(computeStreak(m, T)).toMatchObject({ days: 4, trained: 2, todayDone: true });
  });

  it('a run of only rest days is not a streak', () => {
    const m: DayMap = { '2026-12-10': 'rest', '2026-12-11': 'rest' };
    expect(computeStreak(m, T).days).toBe(0);
  });

  it('rest days before the first training day of the run do not count', () => {
    const m: DayMap = { '2026-12-07': 'rest', '2026-12-08': 'rest', '2026-12-09': 'train', '2026-12-10': 'train' };
    expect(computeStreak(m, T)).toMatchObject({ days: 2, since: '2026-12-09' });
  });

  it('respects notBefore (pair streak only since the friendship)', () => {
    const m: DayMap = { '2026-12-08': 'train', '2026-12-09': 'train', '2026-12-10': 'train', '2026-12-11': 'train' };
    expect(computeStreak(m, T, '2026-12-10')).toMatchObject({ days: 2, since: '2026-12-10' });
  });

  it('crosses month and year boundaries', () => {
    const m: DayMap = { '2026-12-30': 'train', '2026-12-31': 'train', '2027-01-01': 'train' };
    expect(computeStreak(m, '2027-01-01').days).toBe(3);
  });
});

describe('mergePair', () => {
  it('keeps only days where both kept their streak', () => {
    const a: DayMap = { '2026-12-09': 'train', '2026-12-10': 'rest', '2026-12-11': 'train' };
    const b: DayMap = { '2026-12-09': 'train', '2026-12-10': 'rest' };
    expect(mergePair(a, b)).toEqual({ '2026-12-09': 'train', '2026-12-10': 'rest' });
  });

  it('one rests and the other trains: the day counts as training', () => {
    expect(mergePair({ d: 'rest' }, { d: 'train' })).toEqual({ d: 'train' });
  });

  it('pair streak breaks if one of them misses a day', () => {
    const a: DayMap = { '2026-12-09': 'train', '2026-12-10': 'train', '2026-12-11': 'train' };
    const b: DayMap = { '2026-12-09': 'train', '2026-12-11': 'train' };
    expect(computeStreak(mergePair(a, b), T).days).toBe(1);
  });
});

describe('buildDayMap', () => {
  it('training wins over planned rest on the same day and future rest is ignored', () => {
    expect(buildDayMap(['2026-12-10'], ['2026-12-10', '2026-12-11', '2026-12-12'], T)).toEqual({ '2026-12-10': 'train', '2026-12-11': 'rest' });
  });
});
