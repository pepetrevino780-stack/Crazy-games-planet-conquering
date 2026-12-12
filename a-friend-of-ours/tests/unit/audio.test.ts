import { describe, expect, it } from 'vitest';
import audio from '../../data/audio.json';
import { trackFor } from '../../src/audio/music';

const launch = new Set(audio.music.filter((m) => m.launch).map((m) => m.key));
const shipsLaunch = (k: string) => launch.has(k);

describe('music moments (data/audio.json)', () => {
  it('every moment plays a launch track when only the launch tracks ship', () => {
    for (const moment of Object.keys(audio.moments))
      expect(launch.has(trackFor(moment, shipsLaunch) ?? '')).toBe(true);
  });
  it('a missing track falls back through the table', () => {
    expect(trackFor('office_night', shipsLaunch)).toBe('music_office');
    expect(trackFor('suspicion>=50', shipsLaunch)).toBe('music_war');
    expect(trackFor('office_night', () => true)).toBe('music_office_alt');
  });
  it('with no files at all nothing resolves, so the generative score plays', () => {
    expect(trackFor('office', () => false)).toBeNull();
    expect(trackFor('no-such-moment', () => true)).toBeNull();
  });
});
