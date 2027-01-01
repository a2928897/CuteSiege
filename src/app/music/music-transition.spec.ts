import { beatSeconds, loopSeconds } from './music-tracks';
import { battleResumePoint, pickTrack, planTransition } from './music-transition';

const beat = beatSeconds('battle');

/** value 是 grid 的整數倍。 */
function expectOnGrid(value: number, grid: number): void {
  expect(Math.abs(value / grid - Math.round(value / grid))).toBeLessThan(1e-6);
}

describe('music transitions', () => {
  it('picks the track from the run state', () => {
    expect(pickTrack({ inRun: false, ended: false, bosses: 0 })).toBe('lobby');
    expect(pickTrack({ inRun: true, ended: false, bosses: 0 })).toBe('battle');
    expect(pickTrack({ inRun: true, ended: false, bosses: 2 })).toBe('boss');
    expect(pickTrack({ inRun: true, ended: true, bosses: 1 })).toBe('lobby');
  });

  it('keeps battle and boss at the same tempo so they can be beat-matched', () => {
    expect(beatSeconds('boss')).toBe(beat);
  });

  it('starts the first track straight away', () => {
    expect(planTransition(null, 'lobby', 0, 0)).toMatchObject({ startIn: 0, offset: 0 });
  });

  it('lands the boss downbeat on a half-bar of the battle track within a bar', () => {
    for (const position of [0, 0.4, 7.123, 60.01, loopSeconds('battle') - 0.01]) {
      const plan = planTransition('battle', 'boss', position, 0);
      expect(plan.startIn).toBeGreaterThan(0);
      expect(plan.startIn + plan.fade).toBeLessThan(beat * 4);
      expectOnGrid(position + plan.startIn + plan.fade, beat * 2);
      expect((plan.offset + plan.fade) % loopSeconds('boss')).toBeCloseTo(0, 6);
    }
  });

  it('returns to the battle track on a bar line where it left off', () => {
    const landing = battleResumePoint(33.3);
    expect(landing).toBeGreaterThanOrEqual(33.3);
    expectOnGrid(landing, beat * 4);
    const plan = planTransition('boss', 'battle', 5.5, landing);
    expectOnGrid(5.5 + plan.startIn + plan.fade, beat * 4);
    expect(plan.offset + plan.fade).toBeCloseTo(landing, 6);
  });

  it('wraps the resume point at the end of the loop', () => {
    expect(battleResumePoint(loopSeconds('battle') - 0.01)).toBeCloseTo(0, 6);
  });
});
