import { Redirect } from 'expo-router';

// "/" (cold start while signed in) lands on Squads, the app's main screen.
export default function Index() {
  return <Redirect href="/(tabs)/squads" />;
}
