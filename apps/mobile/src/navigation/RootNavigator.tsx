import {
  DarkTheme,
  NavigationContainer,
  type Theme,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';

import { IncomingPhotos } from '@/components/memories/IncomingPhotos';
import { deviceStorageAvailable } from '@/lib/photoActions';
import { useAppState } from '@/store/AppStore';
import { CreateTripScreen } from '@/screens/CreateTripScreen';
import { LoginScreen } from '@/screens/LoginScreen';
import { TripCreatedSuccessScreen } from '@/screens/TripCreatedSuccessScreen';
import { TripDetailScreen } from '@/screens/TripDetailScreen';
import { currentScreen, telemetry } from '@/telemetry';
import { palette } from '@/theme/palette';

import { MainTabs } from './MainTabs';
import { linking } from './sectionLinks';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Tema di React Navigation allineato alla palette: niente flash bianchi tra una schermata e l'altra. */
const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: palette.accent,
    background: palette.background,
    card: palette.surface,
    text: palette.text,
    border: palette.border,
  },
};

/**
 * Router principale.
 *
 * L'autenticazione decide quale gruppo di schermate esiste: finché non si è
 * dentro, la sola rotta montata è il Login — non c'è nessun "torna indietro"
 * che riporti a una schermata protetta.
 */
export function RootNavigator() {
  const { authenticated } = useAppState();
  const navigation = useNavigationContainerRef<RootStackParamList>();

  /** Ogni cambio di schermata è una visita: nome della schermata e, se c'è, il viaggio. */
  const trackScreen = () => {
    const route = navigation.getCurrentRoute();
    if (!route || route.name === currentScreen.name) return;
    currentScreen.name = route.name;
    // Il login non è uso dell'app: l'evento verrebbe attribuito a chi entra dopo.
    if (!authenticated) return;
    const params = route.params as { tripId?: string } | undefined;
    telemetry.event('screen_view', { screen: route.name, tripId: params?.tripId });
  };

  return (
    <>
    <NavigationContainer
      theme={navigationTheme}
      linking={linking}
      ref={navigation}
      onReady={trackScreen}
      onStateChange={trackScreen}
    >
      <Stack.Navigator
        // Un link aperto prima del login resta in attesa e si applica appena la sessione c'è.
        UNSTABLE_routeNamesChangeBehavior="lastUnhandled"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.background },
          // Transizione nativa: la spinta laterale è gestita dal sistema, non dal JS.
          animation: 'slide_from_right',
        }}
      >
        {authenticated ? (
          <Stack.Group>
            <Stack.Screen name="Main" component={MainTabs} />
            <Stack.Screen name="TripDetail" component={TripDetailScreen} />
            {/*
              Sale dal basso come una modale, ma resta una rotta normale dello
              stack: così può essere sostituita con la schermata di successo
              senza che l'utente veda due transizioni incatenate.
            */}
            <Stack.Screen
              name="CreateTrip"
              component={CreateTripScreen}
              options={{ animation: 'slide_from_bottom' }}
            />
            <Stack.Screen
              name="TripCreatedSuccess"
              component={TripCreatedSuccessScreen}
              options={{ animation: 'fade', gestureEnabled: false }}
            />
          </Stack.Group>
        ) : (
          <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade' }} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
    {deviceStorageAvailable ? (
      <IncomingPhotos
        onImported={(tripId) => {
          if (navigation.isReady()) navigation.navigate('TripDetail', { tripId, section: 'foto' });
        }}
      />
    ) : null}
    </>
  );
}
