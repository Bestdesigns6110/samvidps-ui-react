import React from 'react';
import { getAvatarColor, getInitials } from '../../utils/formatters';
import './Common.css';

export function Avatar({ name, src, size = 'md', className = '' }) {
  const bg = getAvatarColor(name || 'Samvid');

  return (
    <span
      className={`avatar avatar-${size} ${className}`}
      style={src ? undefined : { backgroundColor: bg }}
      title={name}
    >
      {src ? <img src={src} alt={name || 'Avatar'} /> : getInitials(name)}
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
