import React from 'react';
import { Navigate } from 'react-router-dom';

/**
 * Legacy mock verification page retired.
 * All registrations must use the server-backed multi-step flow.
 */
export const EmailVerification: React.FC = () => (
  <Navigate to="/auth/register/step1" replace />
);
