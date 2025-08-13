import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();

  const validateForm = () => {
    const newErrors = {};
    
    if (!email) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(email)) {
      newErrors.email = 'Email is invalid';
    }
    
    if (!password) {
      newErrors.password = 'Password is required';
    } else if (password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const showToast = (message, type = 'success') => {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <div style="display: flex; align-items: center; gap: var(--space-3);">
        <div style="color: var(--${type}-600);">
          ${type === 'success' ? '✅' : '❌'}
        </div>
        <div>
          <div style="font-weight: 600; margin-bottom: 2px;">
            ${type === 'success' ? 'Success!' : 'Error'}
          </div>
          <div style="font-size: 0.875rem; color: var(--gray-600);">
            ${message}
          </div>
        </div>
      </div>
    `;
    
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.animation = 'slideOut 0.3s ease-in forwards';
      setTimeout(() => document.body.removeChild(toast), 300);
    }, 4000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsLoading(true);
    setErrors({});
    
    try {
      const res = await axios.post('http://localhost:5000/api/users/login', {
        email,
        password,
      });

      const token = res.data.token;
      localStorage.setItem('token', token);

      showToast('Welcome back! Redirecting to dashboard...', 'success');
      
      setTimeout(() => {
        navigate('/dashboard');
      }, 1000);
      
    } catch (err) {
      console.error('Login failed:', err.response?.data || err.message);
      const errorMessage = err.response?.data?.message || 'Login failed. Please try again.';
      showToast(errorMessage, 'error');
      
      if (err.response?.status === 400) {
        setErrors({ general: 'Invalid email or password' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div style={{ marginBottom: 'var(--space-6)', textAlign: 'center' }}>
        <h2 style={{
          fontSize: '1.875rem',
          fontWeight: '700',
          color: 'var(--gray-800)',
          marginBottom: 'var(--space-2)'
        }}>
          Welcome back
        </h2>
        <p style={{
          color: 'var(--gray-500)',
          fontSize: '0.875rem'
        }}>
          Sign in to your account to continue planning amazing trips
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
        {errors.general && (
          <div style={{
            background: 'var(--error-50)',
            border: '1px solid var(--error-200)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-3)',
            color: 'var(--error-600)',
            fontSize: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)'
          }}>
            <span>⚠️</span>
            {errors.general}
          </div>
        )}

        <div>
          <label style={{
            display: 'block',
            marginBottom: 'var(--space-2)',
            fontWeight: '500',
            color: 'var(--gray-700)',
            fontSize: '0.875rem'
          }}>
            Email Address
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors(prev => ({ ...prev, email: null }));
              }}
              className="input"
              placeholder="Enter your email"
              style={{
                paddingLeft: 'var(--space-10)',
                borderColor: errors.email ? 'var(--error-300)' : undefined
              }}
            />
            <div style={{
              position: 'absolute',
              left: 'var(--space-3)',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--gray-400)'
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                <polyline points="22,6 12,13 2,6"/>
              </svg>
            </div>
          </div>
          {errors.email && (
            <p style={{
              color: 'var(--error-600)',
              fontSize: '0.75rem',
              marginTop: 'var(--space-1)'
            }}>
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label style={{
            display: 'block',
            marginBottom: 'var(--space-2)',
            fontWeight: '500',
            color: 'var(--gray-700)',
            fontSize: '0.875rem'
          }}>
            Password
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors(prev => ({ ...prev, password: null }));
              }}
              className="input"
              placeholder="Enter your password"
              style={{
                paddingLeft: 'var(--space-10)',
                paddingRight: 'var(--space-10)',
                borderColor: errors.password ? 'var(--error-300)' : undefined
              }}
            />
            <div style={{
              position: 'absolute',
              left: 'var(--space-3)',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--gray-400)'
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <circle cx="12" cy="16" r="1"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
            </div>
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{
                position: 'absolute',
                right: 'var(--space-3)',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: 'var(--gray-400)',
                cursor: 'pointer'
              }}
            >
              {showPassword ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                  <line x1="1" y1="1" x2="23" y2="23"/>
                </svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                  <circle cx="12" cy="12" r="3"/>
                </svg>
              )}
            </button>
          </div>
          {errors.password && (
            <p style={{
              color: 'var(--error-600)',
              fontSize: '0.75rem',
              marginTop: 'var(--space-1)'
            }}>
              {errors.password}
            </p>
          )}
        </div>

        {/* Remember me row (ללא קישור ישיר כדי לא לכפול את "Forgot") */}
        <div style={{
          display: 'flex',
          justifyContent: 'flex-start',
          alignItems: 'center'
        }}>
          <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            fontSize: '0.875rem',
            color: 'var(--gray-600)',
            cursor: 'pointer'
          }}>
            <input
              type="checkbox"
              style={{
                width: '16px',
                height: '16px',
                accentColor: 'var(--primary-500)'
              }}
            />
            Remember me
          </label>
        </div>

        {/* Footer links */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 'var(--space-4)'
          }}
        >
          <Link
            to="/forgot-password"
            style={{ color: 'var(--primary-600)', textDecoration: 'none', fontWeight: 500 }}
            onMouseOver={(e) => (e.target.style.textDecoration = 'underline')}
            onMouseOut={(e) => (e.target.style.textDecoration = 'none')}
          >
            Forgot your password?
          </Link>

          <Link
            to="/?mode=register"
            style={{ color: 'var(--primary-600)', textDecoration: 'none', fontWeight: 500 }}
            onMouseOver={(e) => (e.target.style.textDecoration = 'underline')}
            onMouseOut={(e) => (e.target.style.textDecoration = 'none')}
          >
            Create an account
          </Link>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-primary btn-lg"
          style={{
            width: '100%',
            position: 'relative',
            marginTop: 'var(--space-2)'
          }}
        >
          {isLoading ? (
            <>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                style={{
                  animation: 'spin 1s linear infinite'
                }}
              >
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 2v10l3.09 3.09"/>
              </svg>
              Signing in...
            </>
          ) : (
            <>
              Sign In
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14"/>
                <path d="M12 5l7 7-7 7"/>
              </svg>
            </>
          )}
        </button>
      </form>

      <style jsx>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        
        @keyframes slideOut {
          to {
            transform: translateX(100%);
            opacity: 0;
          }
        }
      `}</style>
    </>
  );
}

export default LoginForm;
