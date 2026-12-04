import { describe, expect, it } from '@jest/globals';
import { getStateFromPath } from '@react-navigation/native';

import { getTripSection, linking, sectionLink } from './sectionLinks';

type Dest = { name: string; params?: Record<string, string> } | undefined;

function destination(path: string): Dest {
  let state: any = getStateFromPath(path, linking.config as any);
  while (state) {
    const route = state.routes[state.index ?? 0];
    if (!route.state) return { name: route.name, params: route.params };
    state = route.state;
  }
}

describe('section links', () => {
  it('target the right hub, profile and trip sections', () => {
    expect(sectionLink('profilo')).toBe('vibemakers://profilo');
    expect(destination('viaggi/past')).toEqual({ name: 'MyTrips', params: { status: 'past' } });
    expect(destination('profilo')).toEqual({ name: 'Profile', params: undefined });
    expect(destination('viaggio/islanda%20on%20the%20road/diario')).toEqual({
      name: 'TripDetail',
      params: { tripId: 'islanda on the road', section: 'diario' },
    });
    expect(linking.filter?.('vibemakers://expo-sharing')).toBe(false);
    expect(linking.filter?.('vibemakers://profilo')).toBe(true);
  });

  it('opens memories for past trips even from an old Organizza link', () => {
    const section = destination('viaggio/marocco/organizza')?.params?.section;
    expect(getTripSection('past', section)).toBe('foto');
    expect(getTripSection('ongoing', section)).toBe('organizza');
    expect(getTripSection('past', 'diario')).toBe('diario');
  });
});
