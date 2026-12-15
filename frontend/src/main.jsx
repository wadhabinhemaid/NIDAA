import React from 'react';
import ReactDOM from 'react-dom/client';
import './shared/ui/index.js';
import VisitorApp from './visitor/VisitorApp.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <VisitorApp />
  </React.StrictMode>,
);
