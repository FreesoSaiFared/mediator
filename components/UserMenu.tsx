'use client';

import { useState, useRef, useEffect } from 'react';
import { User as UserIcon, Menu, X, LogOut, Heart, UserCircle, Puzzle } from 'lucide-react';
import { logout } from '@/lib/firebase';
import { User } from '@/types';

interface UserMenuProps {
  profile: User;
  onOpenAbout: () => void;
  onOpenReconnect: () => void;
}

export default function UserMenu({ profile, onOpenAbout, onOpenReconnect }: UserMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="p-2 text-zinc-600 hover:bg-zinc-100 rounded-full transition-colors"
      >
        {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-zinc-100 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="px-4 py-3 border-b border-zinc-100 mb-1">
            <p className="text-sm font-semibold text-zinc-900 truncate">{profile.displayName}</p>
            <p className="text-xs text-zinc-500 truncate">{profile.email}</p>
          </div>

          <button
            onClick={() => {
              setIsOpen(false);
              onOpenAbout();
            }}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            <UserCircle className="w-4 h-4 text-zinc-400" />
            About Myself
          </button>

          <button
            onClick={() => {
              setIsOpen(false);
              onOpenReconnect();
            }}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            <Heart className="w-4 h-4 text-zinc-400" />
            Reconnect with partner
          </button>

          <a
            href="/api/extension"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            <Puzzle className="w-4 h-4 text-zinc-400" />
            Install Browser Extension
          </a>

          <div className="h-px bg-zinc-100 my-1" />

          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      )}
    </div>
  );
}
