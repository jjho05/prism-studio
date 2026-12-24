import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/fonts.css';
import './styles/suite.css';
import './styles/studio-common.css';
import './studies/fourier/fourier.css';
import './styles/studio3d.css';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
