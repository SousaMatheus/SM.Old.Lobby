import { describe, expect, it } from 'vitest';
import {
  AUTO_START_PHASE,
  duskAt,
  nextTimeOfDayMode,
  phaseForTimeMode,
  sampleAtmosphereLook,
} from '../../src/world/atmosphere';

describe('Atmosphere cycle & Koprulu lighting interpolation', () => {
  it('computes golden-hour warmth curve peaking halfway between day and night', () => {
    expect(duskAt(0)).toBe(0);
    expect(duskAt(1)).toBe(0);
    expect(duskAt(0.5)).toBeCloseTo(1, 5);
    expect(duskAt(0.68)).toBeGreaterThan(0.4);
  });

  it('cycles time-of-day modes cleanly across auto, golden, day, and night', () => {
    expect(nextTimeOfDayMode('auto')).toBe('golden');
    expect(nextTimeOfDayMode('golden')).toBe('day');
    expect(nextTimeOfDayMode('day')).toBe('night');
    expect(nextTimeOfDayMode('night')).toBe('auto');

    expect(phaseForTimeMode('golden')).toBeCloseTo(AUTO_START_PHASE, 5);
    expect(phaseForTimeMode('day')).toBeCloseTo(0.48, 5);
    expect(phaseForTimeMode('night')).toBe(0);
    expect(phaseForTimeMode('auto', 0.25)).toBeCloseTo(0.25, 5);
  });

  it('keeps lighting warm & legible across golden hour, day, night, and rain', () => {
    const dayLook = sampleAtmosphereLook(0.48, false);
    const goldenLook = sampleAtmosphereLook(0.68, false);
    const nightLook = sampleAtmosphereLook(0.0, false);
    const rainyLook = sampleAtmosphereLook(0.48, true);

    expect(dayLook.daylight).toBeGreaterThan(0.95);
    expect(dayLook.starOpacity).toBe(0);

    expect(goldenLook.moonOpacity).toBeGreaterThan(0.8);
    expect(goldenLook.sunIntensity).toBeGreaterThan(1.4);

    expect(nightLook.starOpacity).toBeCloseTo(1, 4);
    expect(nightLook.moonOpacity).toBeCloseTo(1, 4);
    expect(nightLook.exposure).toBeGreaterThanOrEqual(1.15);

    expect(rainyLook.fogFar).toBeLessThan(dayLook.fogFar);
    expect(rainyLook.sunIntensity).toBeLessThan(dayLook.sunIntensity);
  });
});
