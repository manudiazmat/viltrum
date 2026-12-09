import { Redirect } from 'expo-router';

/** Unknown addresses (e.g. the web preview opened under another path) go to Inicio. */
export default function NotFound() {
  return <Redirect href="/" />;
}
