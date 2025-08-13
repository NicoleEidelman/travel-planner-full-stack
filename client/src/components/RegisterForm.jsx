import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate, Link } from 'react-router-dom';

function RegisterForm() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [passwordStrength, setPasswordStrength] = useState(0);
  const navigate = useNavigate();

  const calculatePasswordStrength = (password) => {
    let strength = 0;
    if (password.length >= 8) strength += 1;
    if (/[a-z]/.test(password)) strength += 1;
    if (/[A-Z]/.test(password)) strength += 1;
    if (/[0-9]/.test(password)) strength += 1;
    if (/[^A-Za-z0-9]/.test(password)) strength += 1;
    return strength;
  };

  const getPasswordStrengthText = (strength) => {
    switch (strength) {
      case 0:
      case 1: return { text: 'Very Weak', color: 'var(--error-500)' };
      case 2: return { text: 'Weak', color: 'var(--warning-500)' };
      case 3: return { text: 'Medium', color: 'var(--warning-500)' };
      case 4: return { text: 'Strong', color: 'var(--success-500)' };
      case 5: return { text: 'Very Strong', color: 'var(--success-600)' };
      default: return { text: '', color: '' };
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = 'Full name is required';
    } else if (formData.name.trim().length < 2) {
      newErrors.name = 'Name must be at least 2 characters';
    }
    if (!formData.email) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Email is invalid';
    }
    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }
    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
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

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (field === 'password') {
      setPasswordStrength(calculatePasswordStrength(value));
    }
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    setIsLoading(true);
    setErrors({});
    try {
      await axios.post('http://localhost:5000/api/users/register', {
        name: formData.name.trim(),
        email: formData.email,
        password: formData.password,
      });
      showToast('Account created successfully! Redirecting to sign in...', 'success');
      setTimeout(() => {
        navigate('/?mode=login', { replace: true });
      }, 1500);
    } catch (err) {
      console.error('Registration failed:', err.response?.data || err.message);
      const errorMessage = err.response?.data?.message || 'Registration failed. Please try again.';
      showToast(errorMessage, 'error');
      if (err.response?.status === 400 && errorMessage.includes('exists')) {
        setErrors({ email: 'This email is already registered' });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const strengthInfo = getPasswordStrengthText(passwordStrength);

  return (
    <>
      <div style={{ marginBottom: 'var(--space-6)', textAlign: 'center' }}>
        <h2 style={{
          fontSize: '1.875rem',
          fontWeight: '700',
          color: 'var(--gray-800)',
          marginBottom: 'var(--space-2)'
        }}>
          Create account
        </h2>
        <p style={{ color: 'var(--gray-500)', fontSize: '0.875rem' }}>
          Join thousands of adventurers planning amazing trips
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {/* Full Name */}
        <div>
          <label style={{
            display: 'block',
            marginBottom: 'var(--space-2)',
            fontWeight: '500',
            color: 'var(--gray-700)',
            fontSize: '0.875rem'
          }}>
            Full Name
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange('name', e.target.value)}
              className="input"
              placeholder="Enter your full name"
              style={{ paddingLeft: 'var(--space-10)', borderColor: errors.name ? 'var(--error-300)' : undefined }}
            />
            <div style={{
              position: 'absolute',
              left: 'var(--space-3)',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--gray-400)'
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                <circle cx="12" cy="7" r="4"/>
              </svg>
            </div>
          </div>
          {errors.name && (
            <p style={{ color: 'var(--error-600)', fontSize: '0.75rem', marginTop: 'var(--space-1)' }}>
              {errors.name}
            </p>
          )}
        </div>

        {/* Email */}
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
              value={formData.email}
              onChange={(e) => handleInputChange('email', e.target.value)}
              className="input"
              placeholder="Enter your email"
              style={{ paddingLeft: 'var(--space-10)', borderColor: errors.email ? 'var(--error-300)' : undefined }}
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
            <p style={{ color: 'var(--error-600)', fontSize: '0.75rem', marginTop: 'var(--space-1)' }}>
              {errors.email}
            </p>
          )}
        </div>

        {/* Password */}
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
              value={formData.password}
              onChange={(e) => handleInputChange('password', e.target.value)}
              className="input"
              placeholder="Create a strong password"
              style={{ paddingLeft: 'var(--space-10)', paddingRight: 'var(--space-10)', borderColor: errors.password ? 'var(--error-300)' : undefined }}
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

          {/* Password strength */}
          {formData.password && (
            <div style={{ marginTop: 'var(--space-2)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-1)', marginBottom: 'var(--space-1)' }}>
                {[1, 2, 3, 4, 5].map((level) => (
                  <div
                    key={level}
                    style={{
                      flex: 1,
                      height: '4px',
                      borderRadius: '2px',
                      background: passwordStrength >= level ? strengthInfo.color : 'var(--gray-200)',
                      transition: 'all var(--transition-fast)'
                    }}
                  />
                ))}
              </div>
              <p style={{ fontSize: '0.75rem', color: strengthInfo.color, fontWeight: '500' }}>
                Password strength: {strengthInfo.text}
              </p>
            </div>
          )}

          {errors.password && (
            <p style={{ color: 'var(--error-600)', fontSize: '0.75rem', marginTop: 'var(--space-1)' }}>
              {errors.password}
            </p>
          )}
        </div>

        {/* Confirm Password */}
        <div>
          <label style={{
            display: 'block',
            marginBottom: 'var(--space-2)',
            fontWeight: '500',
            color: 'var(--gray-700)',
            fontSize: '0.875rem'
          }}>
            Confirm Password
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              value={formData.confirmPassword}
              onChange={(e) => handleInputChange('confirmPassword', e.target.value)}
              className="input"
              placeholder="Confirm your password"
              style={{
                paddingLeft: 'var(--space-10)',
                paddingRight: 'var(--space-10)',
                borderColor: errors.confirmPassword
                  ? 'var(--error-300)'
                  : (formData.confirmPassword && formData.password === formData.confirmPassword)
                    ? 'var(--success-300)'
                    : undefined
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
                <path d="M9 12l2 2 4-4"/>
                <path d="M21 12c-1 0-3-1-3-3s2-3 3-3 3 1 3 3-2 3-3 3"/>
                <path d="M3 12c1 0 3-1 3-3s-2-3-3-3-3 1-3 3 2 3 3 3"/>
                <path d="M12 3v18"/>
              </svg>
            </div>
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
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
              {showConfirmPassword ? (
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

          {errors.confirmPassword && (
            <p style={{ color: 'var(--error-600)', fontSize: '0.75rem', marginTop: 'var(--space-1)' }}>
              {errors.confirmPassword}
            </p>
          )}

          {formData.confirmPassword && formData.password === formData.confirmPassword && (
            <p style={{
              color: 'var(--success-600)',
              fontSize: '0.75rem',
              marginTop: 'var(--space-1)',
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-1)'
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="20,6 9,17 4,12"/>
              </svg>
              Passwords match
            </p>
          )}
        </div>

        {/* Terms and Conditions (FIXED accessibility) */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)', margin: 'var(--space-2) 0' }}>
          <input
            type="checkbox"
            id="terms"
            required
            style={{ width: '18px', height: '18px', accentColor: 'var(--primary-500)', marginTop: '2px' }}
          />
          <label htmlFor="terms" style={{ fontSize: '0.875rem', color: 'var(--gray-600)', lineHeight: 1.5, cursor: 'pointer' }}>
            I agree to the{' '}
            <Link
              to="/terms"
              style={{ color: 'var(--primary-600)', textDecoration: 'none', fontWeight: 500 }}
              onMouseOver={(e) => (e.target.style.textDecoration = 'underline')}
              onMouseOut={(e) => (e.target.style.textDecoration = 'none')}
            >
              Terms of Service
            </Link>
            {' '}and{' '}
            <Link
              to="/privacy"
              style={{ color: 'var(--primary-600)', textDecoration: 'none', fontWeight: 500 }}
              onMouseOver={(e) => (e.target.style.textDecoration = 'underline')}
              onMouseOut={(e) => (e.target.style.textDecoration = 'none')}
            >
              Privacy Policy
            </Link>
          </label>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading}
          className="btn btn-secondary btn-lg"
          style={{ width: '100%', position: 'relative', marginTop: 'var(--space-2)' }}
        >
          {isLoading ? (
            <>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ animation: 'spin 1s linear infinite' }}>
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 2v10l3.09 3.09"/>
              </svg>
              Creating account...
            </>
          ) : (
            <>
              Create Account
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M22 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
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
          to { transform: translateX(100%); opacity: 0; }
        }
      `}</style>
    </>
  );
}

export default RegisterForm;
