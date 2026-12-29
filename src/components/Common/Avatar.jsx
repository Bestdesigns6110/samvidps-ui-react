import React, { useEffect, useState } from 'react';
import { getAvatarColor } from '../../utils/formatters';
import './Common.css';

function DefaultProfileGraphic({ bg }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="100%"
      height="100%"
      role="img"
      aria-hidden="true"
      style={{ display: 'block', backgroundColor: bg }}
    >
      <circle cx="32" cy="24" r="11" fill="rgba(255, 255, 255, 0.92)" />
      <path
        d="M12 56c1.8-10.8 10.2-17 20-17s18.2 6.2 20 17"
        fill="rgba(255, 255, 255, 0.92)"
      />
    </svg>
  );
}

export function Avatar({ name, src, size = 'md', className = '' }) {
  const [imgError, setImgError] = useState(false);
  const bg = getAvatarColor(name || 'Samvid');

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const showImage = Boolean(src) && !imgError;

  return (
    <span
      className={`avatar avatar-${size} ${className}`}
      style={showImage ? undefined : { backgroundColor: bg }}
      title={name}
    >
      {showImage ? (
        <img
          src={src}
          alt={name || 'Avatar'}
          onError={() => setImgError(true)}
        />
      ) : (
        <DefaultProfileGraphic bg={bg} />
      )}
    </span>
  );
}

export function AvatarStack({ people = [], max = 3 }) {
  const visible = people.slice(0, max);
  const extra = people.length - visible.length;

  return (
    <div className="avatar-stack">
      {visible.map((person) => (
        <Avatar key={person.id} name={person.fullName} src={person.profileImage} size="xs" />
      ))}
      {extra > 0 && <span className="avatar-overflow">+{extra}</span>}
    </div>
  );
}
