import React from 'react';
import { Navigate } from 'react-router-dom';

function ProtectedRoute({ children }) {
  const token = localStorage.getItem('token');
  if (!token) {
    // אין טוקן? מחזירים לדף ההתחברות המפורש
    return <Navigate to="/?mode=login" replace />;
  }
  return children;
}

export default ProtectedRoute;
