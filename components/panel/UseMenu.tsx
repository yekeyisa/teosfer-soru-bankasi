"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/app/context/AuthContext";
import {
  User,
  Settings,
  LogOut,
  Coins,
  ChevronDown,
} from "lucide-react";

export default function UserMenu() {
  const { user, profile, signOut } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    "Öğrenci";

  const credits = profile?.credits ?? 10;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    return () =>
      document.removeEventListener(
        "mousedown",
        handleClickOutside
      );
  }, []);

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2.5 p-1.5 rounded-2xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition"
      >
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#1657C8] to-[#1657C8] flex items-center justify-center text-white font-black text-sm shadow-md shadow-[#1657C8]/20">
          {displayName.charAt(0).toUpperCase()}
        </div>

        <div className="hidden sm:flex flex-col text-left">
          <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate max-w-[100px]">
            {displayName}
          </span>

          <span className="text-[10px] text-[#1657C8] dark:text-[#1657C8] font-extrabold flex items-center gap-0.5">
            <Coins size={10} /> {credits} Kredi
          </span>
        </div>

        <ChevronDown
          size={14}
          className="text-slate-400 hidden sm:block"
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-[#0e131f] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl py-2 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-800">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {displayName}
            </p>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user?.email}
            </p>
          </div>

          <div className="py-1">
            <Link
              href="/panel/profil"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <User size={15} className="text-slate-400" />
              Profilim
            </Link>

            <Link
              href="/panel/ayarlar"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <Settings size={15} className="text-slate-400" />
              Ayarlar
            </Link>
          </div>

          <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              onClick={() => {
                setIsOpen(false);
                signOut?.();
              }}
              className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              <LogOut size={15} />
              Çıkış Yap
            </button>
          </div>
        </div>
      )}
    </div>
  );
}