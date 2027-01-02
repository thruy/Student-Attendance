import React from 'react';
import ReactDOM from 'react-dom/client';
// bootstrap + theme phải nạp trước App để CSS của các component ghi đè được
import "bootstrap/dist/css/bootstrap.min.css"
import './theme.css';
import App from './App';
import { BrowserRouter } from 'react-router-dom';
import AuthProvider from './context/AuthContext';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <>
    {/* <React.StrictMode> */}
    <AuthProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AuthProvider>

    {/* </React.StrictMode> */}
  </>
);
