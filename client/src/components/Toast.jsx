import React, { useState, useEffect } from 'react';

// Toast Hook for easy usage across components
export const useToast = () => {
  const showToast = (message, type = 'success', duration = 4000) => {
    const toastContainer = document.getElementById('toast-container') || createToastContainer();
    
    const toast = document.createElement('div');
    toast.className = `toast-item toast-${type}`;
    toast.innerHTML = `
      <div class="toast-content">
        <div class="toast-icon">
          ${getToastIcon(type)}
        </div>
        <div class="toast-text">
          <div class="toast-title">
            ${getToastTitle(type)}
          </div>
          <div class="toast-message">
            ${message}
          </div>
        </div>
        <button class="toast-close" onclick="this.parentElement.remove()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    `;
    
    toastContainer.appendChild(toast);
    
    // Animate in
    requestAnimationFrame(() => {
      toast.style.animation = 'toast-slide-in 0.3s ease-out forwards';
    });
    
    // Auto remove
    setTimeout(() => {
      if (toast.parentElement) {
        toast.style.animation = 'toast-slide-out 0.3s ease-in forwards';
        setTimeout(() => {
          if (toast.parentElement) {
            toast.remove();
          }
        }, 300);
      }
    }, duration);
  };

  return { showToast };
};

const createToastContainer = () => {
  const container = document.createElement('div');
  container.id = 'toast-container';
  container.className = 'toast-container';
  document.body.appendChild(container);
  
  // Add styles
  const style = document.createElement('style');
  style.textContent = `
    .toast-container {
      position: fixed;
      top: var(--space-6);
      right: var(--space-6);
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: var(--space-3);
      pointer-events: none;
    }
    
    .toast-item {
      pointer-events: auto;
      background: white;
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-xl);
      border: 1px solid var(--gray-200);
      min-width: 320px;
      max-width: 400px;
      opacity: 0;
      transform: translateX(100%);
    }
    
    .toast-content {
      display: flex;
      align-items: flex-start;
      gap: var(--space-3);
      padding: var(--space-4);
    }
    
    .toast-icon {
      flex-shrink: 0;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      font-size: 14px;
    }
    
    .toast-text {
      flex: 1;
      min-width: 0;
    }
    
    .toast-title {
      font-weight: 600;
      font-size: 0.875rem;
      margin-bottom: 2px;
      color: var(--gray-800);
    }
    
    .toast-message {
      font-size: 0.875rem;
      color: var(--gray-600);
      line-height: 1.4;
    }
    
    .toast-close {
      flex-shrink: 0;
      background: none;
      border: none;
      color: var(--gray-400);
      cursor: pointer;
      padding: 2px;
      border-radius: 4px;
      transition: all var(--transition-fast);
    }
    
    .toast-close:hover {
      color: var(--gray-600);
      background: var(--gray-100);
    }
    
    .toast-success {
      border-left: 4px solid var(--success-500);
    }
    
    .toast-success .toast-icon {
      background: var(--success-100);
      color: var(--success-600);
    }
    
    .toast-error {
      border-left: 4px solid var(--error-500);
    }
    
    .toast-error .toast-icon {
      background: var(--error-100);
      color: var(--error-600);
    }
    
    .toast-warning {
      border-left: 4px solid var(--warning-500);
    }
    
    .toast-warning .toast-icon {
      background: var(--warning-100);
      color: var(--warning-600);
    }
    
    .toast-info {
      border-left: 4px solid var(--primary-500);
    }
    
    .toast-info .toast-icon {
      background: var(--primary-100);
      color: var(--primary-600);
    }
    
    @keyframes toast-slide-in {
      from {
        opacity: 0;
        transform: translateX(100%);
      }
      to {
        opacity: 1;
        transform: translateX(0);
      }
    }
    
    @keyframes toast-slide-out {
      from {
        opacity: 1;
        transform: translateX(0);
      }
      to {
        opacity: 0;
        transform: translateX(100%);
      }
    }
    
    @media (max-width: 640px) {
      .toast-container {
        top: var(--space-4);
        right: var(--space-4);
        left: var(--space-4);
      }
      
      .toast-item {
        min-width: auto;
        max-width: none;
      }
    }
  `;
  
  if (!document.head.querySelector('#toast-styles')) {
    style.id = 'toast-styles';
    document.head.appendChild(style);
  }
  
  return container;
};

const getToastIcon = (type) => {
  switch (type) {
    case 'success':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <polyline points="20,6 9,17 4,12"></polyline>
      </svg>`;
    case 'error':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="15" y1="9" x2="9" y2="15"></line>
        <line x1="9" y1="9" x2="15" y2="15"></line>
      </svg>`;
    case 'warning':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
        <line x1="12" y1="9" x2="12" y2="13"></line>
        <line x1="12" y1="17" x2="12.01" y2="17"></line>
      </svg>`;
    case 'info':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10"></circle>
        <line x1="12" y1="16" x2="12" y2="12"></line>
        <line x1="12" y1="8" x2="12.01" y2="8"></line>
      </svg>`;
    default:
      return '';
  }
};

const getToastTitle = (type) => {
  switch (type) {
    case 'success':
      return 'Success!';
    case 'error':
      return 'Error';
    case 'warning':
      return 'Warning';
    case 'info':
      return 'Info';
    default:
      return 'Notification';
  }
};

// React component version (optional)
const Toast = ({ message, type = 'success', onClose, autoClose = true, duration = 4000 }) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (autoClose) {
      const timer = setTimeout(() => {
        setIsVisible(false);
        setTimeout(() => onClose?.(), 300);
      }, duration);

      return () => clearTimeout(timer);
    }
  }, [autoClose, duration, onClose]);

  if (!isVisible) return null;

  return (
    <div className={`toast-item toast-${type}`} style={{
      opacity: 1,
      transform: 'translateX(0)',
      animation: 'toast-slide-in 0.3s ease-out'
    }}>
      <div className="toast-content">
        <div className="toast-icon" dangerouslySetInnerHTML={{ __html: getToastIcon(type) }} />
        <div className="toast-text">
          <div className="toast-title">{getToastTitle(type)}</div>
          <div className="toast-message">{message}</div>
        </div>
        <button 
          className="toast-close" 
          onClick={() => {
            setIsVisible(false);
            setTimeout(() => onClose?.(), 300);
          }}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>
  );
};

export default Toast;