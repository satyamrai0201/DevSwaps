import React from 'react';

export function GrainNoiseFilter() {
  return (
    <svg className="hidden">
      <defs>
        <filter id="wollo-noise" x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" result="noise" />
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.07 0" />
          <feComposite in2="SourceGraphic" in="gl" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}

// 3D Planet with Concentric Rings (Hero card illustration)
export function PlanetIllustration({ className = "w-48 h-48" }) {
  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* Outer concentric dotted / solid thin rings */}
      <div className="absolute inset-0 rounded-full border border-white/20 scale-125 animate-pulse" />
      <div className="absolute inset-0 rounded-full border border-white/30 scale-110" />
      <div className="absolute inset-0 rounded-full border border-dashed border-white/25 scale-95" />
      
      {/* Planet sphere with rich radial gradient */}
      <div className="w-28 h-28 rounded-full bg-gradient-to-tr from-[var(--brand-primary)] via-[var(--brand-strong)] to-[var(--accent)] shadow-2xl relative overflow-hidden flex items-center justify-center">
        {/* Shadow arc */}
        <div className="absolute -inset-2 bg-gradient-to-b from-transparent via-transparent to-black/35 rounded-full" />
        {/* Subtle highlight */}
        <div className="absolute top-2 left-3 w-8 h-4 rounded-full bg-white/40 blur-[2px] transform -rotate-12" />
      </div>

      {/* Tilted orbital ring */}
      <div className="absolute w-40 h-16 rounded-[100%] border-2 border-white/70 transform -rotate-24 pointer-events-none shadow-sm" />
    </div>
  );
}

// 3D Pink Code Bracket shape "{ }"
export function CodeBracketCard({ className = "" }) {
  return (
    <div className={`bg-[var(--brand-strong)] text-white font-extrabold rounded-2xl p-4 shadow-lg transform rotate-6 border border-white/30 flex items-center justify-center ${className}`}>
      <span className="text-3xl tracking-tighter font-mono select-none drop-shadow-sm">{`{ }`}</span>
    </div>
  );
}

// Abstract SVG Shapes for Section B Purple Transition
export function AbstractShapesBackground() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none opacity-40">
      {/* Floating Pencil */}
      <svg className="absolute top-12 left-10 w-16 h-16 text-[var(--accent)] transform -rotate-45 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>
      </svg>

      {/* Speech Bubble */}
      <svg className="absolute top-1/4 right-12 w-20 h-20 text-[var(--brand-ink)] transform rotate-12 opacity-80" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20 2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h14l4 4V4c0-1.1-.9-2-2-2z" />
      </svg>

      {/* Code / Chat Window */}
      <div className="absolute bottom-16 left-16 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-4 w-44 transform -rotate-6 shadow-xl">
        <div className="flex space-x-1.5 mb-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--brand-strong)]" />
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--accent)]" />
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--brand-primary)]" />
        </div>
        <div className="h-2 w-24 bg-white/30 rounded mb-1.5" />
        <div className="h-2 w-16 bg-white/20 rounded" />
      </div>

      {/* Floating 3D Cube */}
      <svg className="absolute bottom-20 right-20 w-16 h-16 text-[var(--accent-warm)] transform rotate-45 opacity-80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
        <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
        <line x1="12" y1="22.08" x2="12" y2="12"></line>
      </svg>
    </div>
  );
}

// Floating Topic Chip with subtle spring physics
export function FloatingTopicChip({ name, color = 'bg-[var(--surface-muted)]', rotation = 'rotate-0', delay = 0, x = 0, y = 0 }) {
  return (
    <div
      className={`absolute px-4 py-2 rounded-full font-bold text-sm tracking-wide shadow-md border border-black/5 select-none transition-transform duration-300 hover:scale-110 ${color} ${rotation}`}
      style={{
        left: `${x}%`,
        top: `${y}%`,
        animation: `float 4s ease-in-out infinite alternate ${delay}s`
      }}
    >
      {name}
    </div>
  );
}
