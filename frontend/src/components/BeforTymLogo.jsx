import React from 'react';

export function BeforTymIcon({ size = 34, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="55" cy="57" r="28" stroke="#18181B" strokeWidth="6" />
      <circle cx="55" cy="57" r="15.5" stroke="#18181B" strokeWidth="6" />
      <circle cx="36" cy="36" r="13.5" stroke="#18181B" strokeWidth="6" />
    </svg>
  );
}

export default function BeforTymLogo({
  variant = 'full',
  size = 34,
  className = '',
  wordmarkClassName = '',
}) {
  return (
    <span className={`befortym-logo-lockup ${className}`}>
      <BeforTymIcon size={size} className="befortym-icon" />
      {variant === 'full' && (
        <span className={`befortym-wordmark ${wordmarkClassName}`}>
          <span className="brand-befor">Befor</span>
          <span className="brand-tym">Tym</span>
        </span>
      )}
    </span>
  );
}
