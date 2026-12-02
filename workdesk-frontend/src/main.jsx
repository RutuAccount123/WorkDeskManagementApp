import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/app/App.jsx';
import '@/styles/index.css';
import { openPickerOnClick } from '@/utils/openPickerOnClick.js';

openPickerOnClick();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
