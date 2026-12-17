'use client';

/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Layers,
  UserCheck,
  BarChart3,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import { loginAction } from '@/actions/auth';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { IpAttribution } from '@/components/shared/ip-attribution';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get('next') || '';

  const { refreshWorkspace } = useWorkspace();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    try {
      const savedEmail = localStorage.getItem('joehan_login_email');
      const savedRemember = localStorage.getItem('joehan_remember_me');
      if (savedEmail) {
        setEmail(savedEmail);
      }
      if (savedRemember !== null) {
        setRememberMe(savedRemember === 'true');
      }
    } catch {
      // LocalStorage access may be restricted in some environments
    }
  }, []);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const cleanEmail = email.trim();

    // Persist or clear remembered credentials on submit
    try {
      if (rememberMe) {
        localStorage.setItem('joehan_login_email', cleanEmail);
        localStorage.setItem('joehan_remember_me', 'true');
      } else {
        localStorage.removeItem('joehan_login_email');
        localStorage.setItem('joehan_remember_me', 'false');
      }
    } catch {
      // Ignore storage errors
    }

    try {
      const res = await loginAction({ email: cleanEmail, password, rememberMe });
      if (!res.ok) {
        setError(res.error || 'Failed to authenticate. Please check your credentials.');
        setLoading(false);
        return;
      }

      await refreshWorkspace();
      router.push(nextUrl || res.redirectTo || '/it');
    } catch {
      setError('An error occurred during authentication.');
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[420px] bg-white rounded-2xl sm:rounded-3xl shadow-xl shadow-slate-900/10 border border-slate-100 p-6 sm:p-8 transition-all animate-fade-in-up">
      {/* Top Center Icon matching the reference mockup */}
      <div className="flex flex-col items-center text-center">
        <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284c7] shadow-sm mb-3">
          <ShieldCheck className="w-6 h-6" strokeWidth={2} />
        </div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight">
          IT Login
        </h2>
        <p className="mt-1 text-xs text-slate-500 font-medium">
          Sign in to your IT dashboard
        </p>
      </div>

      {error && (
        <div className="mt-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Form Fields matching mockup */}
      <form onSubmit={handleLogin} className="mt-5 space-y-3.5">
        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your official email"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15 outline-none transition-all"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Password
          </label>
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15 outline-none transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-0.5 cursor-pointer"
              tabIndex={-1}
              aria-label="Toggle password visibility"
            >
              {showPassword ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Options Row */}
        <div className="flex items-center justify-between pt-0.5">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-3.5 h-3.5 rounded border-slate-300 text-[#0f2d59] focus:ring-[#0284c7] accent-[#0f2d59]"
            />
            <span className="text-[11px] text-slate-600 font-medium">Remember me</span>
          </label>

          <Link
            href="/forgot-password"
            className="text-[11px] font-semibold text-[#0284c7] hover:text-[#0f2d59] transition-colors"
          >
            Forgot password?
          </Link>
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={loading}
          className="w-full mt-2 inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-[#0f2d59] hover:bg-[#163e77] active:bg-[#0a1f3d] text-white font-semibold text-xs tracking-wide shadow-md shadow-[#0f2d59]/20 hover:shadow-lg hover:shadow-[#0f2d59]/30 transition-all cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Verifying Credentials…</span>
            </>
          ) : (
            <>
              <ArrowRight className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen lg:h-screen w-full overflow-x-hidden lg:overflow-hidden flex flex-col font-sans relative bg-[#07172f]">
      {/* Top Floating Return Link */}
      <div className="absolute top-4 right-6 z-30">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 hover:bg-white text-slate-700 text-xs font-semibold border border-slate-200 shadow-sm backdrop-blur-md transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#0284c7]" />
          <span>Public Issue Desk</span>
        </Link>
      </div>

      <div className="flex-1 min-h-0 w-full grid grid-cols-1 lg:grid-cols-12">
        {/* Left Side: Deep Blue Brand Side with Building Backdrop & Features */}
        <div className="lg:col-span-6 relative overflow-hidden bg-[#07172f] text-white flex flex-col justify-between p-6 sm:p-8 lg:px-12 lg:py-10">
          {/* Architecture Photographic Background */}
          <div
            className="absolute inset-0 bg-cover bg-center pointer-events-none opacity-20 mix-blend-luminosity"
            style={{
              backgroundImage: `url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?q=80&w=2070&auto=format&fit=crop')`,
            }}
          />

          {/* Deep Navy/Slate Gradient Overlays */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#06152d]/92 via-[#0a1f3f]/88 to-[#040e1e]/96 pointer-events-none" />

          {/* Decorative Bottom Curved Swooshes */}
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-[#0284c7] rounded-full blur-3xl opacity-20 pointer-events-none" />
          <div className="absolute -bottom-10 -left-10 w-80 h-36 bg-gradient-to-tr from-[#0284c7] via-[#0369a1] to-[#0f2d59] rounded-tr-[120px] opacity-35 pointer-events-none" />

          {/* Top Logo & GRP Logger Brand */}
          <div className="relative z-10">
            <Link href="/" className="inline-flex items-center gap-3 group">
              <Image
                src="/joehan-logo.png"
                alt="JoeHan Logo"
                width={36}
                height={36}
                className="h-9 w-auto object-contain brightness-110 drop-shadow-md"
                priority
              />
              <div className="flex flex-col">
                <span className="text-lg font-extrabold tracking-tight text-white leading-none">
                  JoeHan
                </span>
                <span className="text-[11px] font-medium text-sky-400 tracking-wide mt-1">
                  IT Support Desk
                </span>
              </div>
            </Link>
          </div>

          {/* Middle: Title with vertical accent and 3 features */}
          <div className="relative z-10 max-w-lg space-y-6 my-auto py-2">
            <div className="flex items-start gap-3.5">
              {/* Vertical Accent Bar */}
              <div className="w-1.5 h-12 bg-[#0284c7] rounded-full shrink-0 mt-1 shadow-sm shadow-sky-500/50" />
              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-[1.15]">
                  IT Personnel Login
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-slate-300 font-normal leading-relaxed">
                  Access the GRP logs dashboard to manage, treat and resolve user reports.
                </p>
              </div>
            </div>

            {/* 3 Pillar Features */}
            <div className="space-y-3.5 pt-1">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-sky-400 shrink-0 backdrop-blur-sm shadow-sm">
                  <Layers className="w-5 h-5" strokeWidth={2.2} />
                </div>
                <span className="text-xs sm:text-sm font-bold text-white tracking-tight">
                  View & Manage Logs
                </span>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-sky-400 shrink-0 backdrop-blur-sm shadow-sm">
                  <UserCheck className="w-5 h-5" strokeWidth={2.2} />
                </div>
                <span className="text-xs sm:text-sm font-bold text-white tracking-tight">
                  Treat and Resolve Issues
                </span>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-sky-400 shrink-0 backdrop-blur-sm shadow-sm">
                  <BarChart3 className="w-5 h-5" strokeWidth={2.2} />
                </div>
                <span className="text-xs sm:text-sm font-bold text-white tracking-tight">
                  Track Performance
                </span>
              </div>
            </div>
          </div>

          {/* Footer note on left */}
          <IpAttribution variant="dark" className="relative z-10" />
        </div>

        {/* Right Side: Clean Light Background with Centered Floating Login Card */}
        <div className="lg:col-span-6 overflow-hidden bg-slate-50 flex items-center justify-center p-6 sm:p-8 relative">
          {/* Subtle background glow */}
          <div className="absolute inset-0 bg-gradient-to-tr from-sky-50/50 via-transparent to-slate-100/50 pointer-events-none" />

          <div className="relative z-10 w-full max-w-[420px]">
            <Suspense
              fallback={
                <div className="w-full bg-white rounded-2xl p-8 text-center text-xs text-slate-500 shadow-xl border border-slate-100">
                  <div className="w-5 h-5 border-2 border-slate-200 border-t-[#0284c7] rounded-full animate-spin mx-auto mb-2" />
                  <span>Loading login portal…</span>
                </div>
              }
            >
              <LoginForm />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
