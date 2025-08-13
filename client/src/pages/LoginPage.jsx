import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import LoginForm from '../components/LoginForm';
import RegisterForm from '../components/RegisterForm';

function useQuery() {
  const { search } = useLocation();
  return useMemo(() => new URLSearchParams(search), [search]);
}

function LoginPage() {
  const navigate = useNavigate();
  const query = useQuery();
  const modeFromUrl = query.get('mode'); // 'login' | 'register' | null

  const [isLogin, setIsLogin] = useState(true);

  // Initialize based on URL (and update when it changes)
  useEffect(() => {
    if (modeFromUrl === 'register') setIsLogin(false);
    else setIsLogin(true); // default or '?mode=login'
  }, [modeFromUrl]);

  // When switching tabs, update URL so state doesn't get "stuck"
  const switchToLogin = () => {
    setIsLogin(true);
    navigate('/?mode=login', { replace: true });
  };
  const switchToRegister = () => {
    setIsLogin(false);
    navigate('/?mode=register', { replace: true });
  };

  return (
    <div style={{
      padding: '2rem',
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
      <div style={{ width: '100%', maxWidth: '500px' }}>
        <div style={{
          background: 'rgba(255,255,255,0.95)',
          padding: '40px',
          borderRadius: '12px',
          boxShadow: '0 8px 32px rgba(0,0,0,0.1)'
        }}>
          <h1 style={{
            textAlign: 'center',
            marginBottom: '30px',
            color: '#333',
            fontSize: '2rem'
          }}>
            🗺️ Personal Trip Planner
          </h1>

          <div style={{
            display: 'flex',
            marginBottom: '30px',
            background: '#f8f9fa',
            borderRadius: '8px',
            padding: '4px'
          }}>
            <button
              onClick={switchToLogin}
              style={{
                flex: 1,
                padding: '12px',
                border: 'none',
                borderRadius: '6px',
                background: isLogin ? '#007bff' : 'transparent',
                color: isLogin ? 'white' : '#666',
                cursor: 'pointer',
                fontWeight: 'bold'
              }}
            >
              Login
            </button>
            <button
              onClick={switchToRegister}
              style={{
                flex: 1,
                padding: '12px',
                border: 'none',
                borderRadius: '6px',
                background: !isLogin ? '#28a745' : 'transparent',
                color: !isLogin ? 'white' : '#666',
                cursor: 'pointer',
                fontWeight: 'bold'
              }}
            >
              Register
            </button>
          </div>

          {isLogin ? <LoginForm /> : <RegisterForm />}
        </div>
      </div>
    </div>
  );
}

export default LoginPage;