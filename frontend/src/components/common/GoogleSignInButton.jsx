import { useEffect, useRef, useState } from 'react';
import { GOOGLE_CLIENT_ID } from '../../constants';

// Module-level state so google.accounts.id.initialize() is only called once
let gsiInitialized = false;
let activeCallback = null;

function handleGsiCredential(response) {
  if (activeCallback) {
    activeCallback(response);
  }
}

export default function GoogleSignInButton({ onCredential, text = 'signin_with' }) {
  const containerRef = useRef(null);
  const [scriptReady, setScriptReady] = useState(() => Boolean(window.google?.accounts?.id));

  useEffect(() => {
    activeCallback = onCredential;
    return () => {
      if (activeCallback === onCredential) {
        activeCallback = null;
      }
    };
  }, [onCredential]);

  useEffect(() => {
    if (scriptReady) return;
    const interval = setInterval(() => {
      if (window.google?.accounts?.id) {
        setScriptReady(true);
        clearInterval(interval);
      }
    }, 150);
    return () => clearInterval(interval);
  }, [scriptReady]);

  useEffect(() => {
    if (!scriptReady || !containerRef.current || !window.google?.accounts?.id) return;

    if (!gsiInitialized) {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGsiCredential,
        ux_mode: 'popup',
      });
      gsiInitialized = true;
    }

    containerRef.current.innerHTML = '';
    const containerWidth = containerRef.current.offsetWidth || 320;
    const buttonWidth = Math.min(360, Math.max(220, containerWidth));

    window.google.accounts.id.renderButton(containerRef.current, {
      theme: 'outline',
      size: 'large',
      width: buttonWidth,
      text,
    });
  }, [scriptReady, text]);

  return (
    <div className="w-full flex flex-col items-center">
      <div ref={containerRef} className="w-full flex justify-center min-h-[44px]" />
    </div>
  );
}
