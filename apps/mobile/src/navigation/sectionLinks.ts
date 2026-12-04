import type { LinkingOptions } from '@react-navigation/native';
import type { TripStatus } from '@/types';

import type { RootStackParamList } from './types';

export const sectionLink = (path: string) => `vibemakers://${path}`;

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [sectionLink('')],
  filter: (url) => !url.split(/[?#]/)[0].endsWith('://expo-sharing'),
  config: {
    initialRouteName: 'Main',
    screens: {
      Login: 'accesso',
      Main: {
        initialRouteName: 'MyTrips',
        screens: {
          MyTrips: 'viaggi/:status?',
          Profile: 'profilo',
        },
      },
      TripDetail: 'viaggio/:tripId/:section?',
      CreateTrip: 'nuovo-viaggio',
      TripCreatedSuccess: 'viaggio-creato/:tripId',
    },
  },
};

export function getTripSection(status: TripStatus | undefined, requested?: string) {
  if (requested === 'organizza' && status !== 'past') return 'organizza';
  return requested === 'diario' ? 'diario' : 'foto';
}
