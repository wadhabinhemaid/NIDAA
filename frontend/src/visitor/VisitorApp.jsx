import './visitor.css';
import { VisitorProvider, useVisitor } from './state/VisitorContext.jsx';
import { isDemo } from './services/index.js';
import SplashScreen from './screens/SplashScreen.jsx';
import LanguageScreen from './screens/LanguageScreen.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import EntranceScreen from './screens/EntranceScreen.jsx';
import GroupScreen from './screens/GroupScreen.jsx';
import VoiceScreen from './screens/VoiceScreen.jsx';
import TextScreen from './screens/TextScreen.jsx';
import CameraScreen from './screens/CameraScreen.jsx';
import AnalysisScreen from './screens/AnalysisScreen.jsx';
import LocationScreen from './screens/LocationScreen.jsx';
import ReviewScreen from './screens/ReviewScreen.jsx';
import SentScreen from './screens/SentScreen.jsx';
import TrackScreen from './screens/TrackScreen.jsx';
import EmergencyScreen from './screens/EmergencyScreen.jsx';
import StatesScreen from './screens/StatesScreen.jsx';

const SCREENS = {
  group: GroupScreen, choose: EntranceScreen, business: GroupScreen,
  splash: SplashScreen, language: LanguageScreen, home: HomeScreen, voice: VoiceScreen, text: TextScreen,
  camera: CameraScreen, analysis: AnalysisScreen, location: LocationScreen, review: ReviewScreen,
  sent: SentScreen, track: TrackScreen, emergency: EmergencyScreen, states: StatesScreen,
};

function Router() {
  const { route, hasChosenLang, draft } = useVisitor();
  let r = route;
  if (!['splash', 'language', 'emergency'].includes(r) && !hasChosenLang) r = 'language';
  if (r === 'location' && !draft.location && !draft.gps) r = 'camera';
  if (r === 'analysis' && !draft.image) r = 'camera';
  if (r === 'states' && !isDemo) r = 'home';
  const Screen = SCREENS[r] || HomeScreen;
  return <Screen key={r} business={r === 'business'} />;
}

export default function VisitorApp() {
  return <VisitorProvider><Router /></VisitorProvider>;
}
