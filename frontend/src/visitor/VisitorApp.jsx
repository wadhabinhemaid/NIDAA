import './visitor.css';
import { useEffect } from 'react';
import { VisitorProvider } from './state/VisitorContext.jsx';
import GroupScreen from './screens/GroupScreen.jsx';

export default function VisitorApp() {
  useEffect(() => {
    const canonical = () => {
      if (location.hash && location.hash !== '#business') history.replaceState(null, '', '#business');
    };
    canonical();
    window.addEventListener('hashchange', canonical);
    return () => window.removeEventListener('hashchange', canonical);
  }, []);
  return <VisitorProvider><GroupScreen /></VisitorProvider>;
}
