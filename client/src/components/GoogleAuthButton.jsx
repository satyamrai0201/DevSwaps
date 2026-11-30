import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { loadGoogleIdentity } from '../services/googleIdentity';

const CLIENT_ID = import.meta.env.GOOGLE_CLIENT_ID || import.meta.env.VITE_GOOGLE_CLIENT_ID;

export default function GoogleAuthButton({ role = 'STUDENT' }) {
  const containerRef = useRef(null);
  const { googleLogin } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!CLIENT_ID || CLIENT_ID.includes('your-google-client-id')) {
      setError('Google sign-in is not configured. Add the Google Client ID to the frontend environment.');
      return undefined;
    }

    loadGoogleIdentity().then((googleId) => {
      if (!active || !containerRef.current) return;
      googleId.initialize({
        client_id: CLIENT_ID,
        callback: async ({ credential }) => {
          if (!active) return;
          setLoading(true);
          setError('');
          try {
            const user = await googleLogin(credential, role);
            navigate(user.role === 'RECRUITER' ? '/recruiter' : '/passport', { replace: true });
          } catch (signInError) {
            setError(signInError.response?.data?.message || signInError.message || 'Google sign-in could not be completed.');
            setLoading(false);
          }
        },
        auto_select: false,
        cancel_on_tap_outside: true
      });
      googleId.renderButton(containerRef.current, {
        type: 'standard', theme: 'outline', size: 'large', text: 'continue_with',
        shape: 'pill', width: Math.min(containerRef.current.clientWidth || 360, 420),
        logo_alignment: 'left'
      });
    }).catch((loadError) => {
      if (active) setError(loadError.message);
    });

    return () => {
      active = false;
      if (containerRef.current) containerRef.current.replaceChildren();
    };
  }, [googleLogin, navigate, role]);

  return (
    <div className="my-3">
      <div ref={containerRef} className={`flex min-h-11 justify-center transition-opacity ${loading ? 'pointer-events-none opacity-50' : ''}`} />
      {loading && <p className="mt-2 text-center text-xs text-gray-500">Signing in securely…</p>}
      {error && <p role="alert" className="mt-2 text-center text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}
