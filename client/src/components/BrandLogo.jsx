import React from 'react';
import { Link } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

export default function BrandLogo({ variant = 'auto', compact = false, className = '' }) {
  const { theme } = useTheme();
  const light = variant === 'light' || (variant === 'auto' && theme === 'dark');
  const src = compact ? '/devswap-symbol.svg' : light ? '/devswap-logo-light.svg' : '/devswap-logo.svg';
  return <Link to="/" aria-label="DevSwap home" className={`inline-flex shrink-0 items-center ${className}`}>
    <img src={src} alt="DevSwap" className={compact ? 'h-10 w-10' : 'h-8 w-[160px]'} />
  </Link>;
}
