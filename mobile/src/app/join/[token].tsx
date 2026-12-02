import { useLocalSearchParams } from 'expo-router';
import SharedDesign from '../../components/SharedDesign';

export default function Join() {
  const { token } = useLocalSearchParams<{ token: string }>();
  return <SharedDesign initialPath={'/join/' + encodeURIComponent(token)} />;
}
