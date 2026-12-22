import * as WebBrowser from 'expo-web-browser';
import { Page, Row } from '../../components/ui';
import { useDashboard } from '../../lib/navigation/navigation';

export function Legal() {
  const { back, go, notice } = useDashboard();
  return <Page title="Legal" back={back}>
    <Row card title="Privacy Policy" onPress={() => {
      void WebBrowser.openBrowserAsync('https://lovat.app/privacy').catch(() => notice('Could not open the Privacy Policy.', true));
    }} />
    <Row card title="Terms of Service" detail="Not available" />
    <Row card title="Third-party licenses" onPress={() => go({ name: 'third-party-licenses' })} />
  </Page>;
}
