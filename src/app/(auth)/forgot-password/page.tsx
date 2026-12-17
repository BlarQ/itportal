'use client';

/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  KeyRound,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  ShieldCheck,
  Smartphone,
  LockKeyhole,
  Check,
} from 'lucide-react';
import {
  requestPasswordResetOtpAction,
  verifyOtpAndResetPasswordAction,
} from '@/actions/auth';
import { IpAttribution } from '@/components/shared/ip-attribution';

type Step = 'email' | 'otp' | 'success';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Resend cooldown timer
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Request OTP
  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);

    try {
      const res = await requestPasswordResetOtpAction(email);
      if (!res.ok) {
        setError(res.error || 'Failed to send OTP code.');
        setLoading(false);
        return;
      }

      setSuccessMsg(res.message || 'Verification code sent to your registered email.');
      setResendCooldown(60);
      setStep('otp');
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  // Resend OTP
  async function handleResendOtp() {
    if (resendCooldown > 0 || loading) return;
    setError(null);
    setLoading(true);

    try {
      const res = await requestPasswordResetOtpAction(email);
      if (!res.ok) {
        setError(res.error || 'Failed to resend code.');
        setLoading(false);
        return;
      }

      setSuccessMsg('A new verification code has been sent.');
      setResendCooldown(60);
    } catch {
      setError('Failed to resend code.');
    } finally {
      setLoading(false);
    }
  }

  // Verify OTP and update password
  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await verifyOtpAndResetPasswordAction({
        email,
        otp: otp.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      });

      if (!res.ok) {
        setError(res.error || 'Failed to reset password.');
        setLoading(false);
        return;
      }

      setStep('success');
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#07172f] text-slate-100 flex flex-col font-sans relative selection:bg-[#0284c7] selection:text-white">
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-screen">
        {/* Left Side: Brand Visuals & Recovery Benefits */}
        <div className="lg:col-span-6 bg-[#07172f] relative p-8 sm:p-12 lg:p-16 flex flex-col justify-between overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800/80">
          {/* Subtle Background Glows */}
          <div className="absolute top-1/4 right-0 w-80 h-80 bg-sky-600/15 rounded-full blur-3xl pointer-events-none" />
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

          {/* Middle: Title with vertical accent & 3 recovery steps */}
          <div className="relative z-10 max-w-lg space-y-6 my-auto py-8">
            <div className="flex items-start gap-3.5">
              <div className="w-1.5 h-12 bg-[#0284c7] rounded-full shrink-0 mt-1 shadow-sm shadow-sky-500/50" />
              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-[1.15]">
                  Self-Service Password Recovery
                </h1>
                <p className="mt-2 text-xs sm:text-sm text-slate-300 font-normal leading-relaxed">
                  Reset your IT staff password securely with a 6-digit One-Time Password (OTP) delivered directly to your registered email.
                </p>
              </div>
            </div>

            {/* 3 Pillars */}
            <div className="space-y-3.5 pt-2">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-sky-400 shrink-0 backdrop-blur-sm shadow-sm">
                  <Smartphone className="w-5 h-5" strokeWidth={2.2} />
                </div>
                <div>
                  <span className="text-xs sm:text-sm font-bold text-white tracking-tight block">
                    1. Instant OTP Delivery
                  </span>
                  <span className="text-[11px] text-slate-400">
                    A temporary 6-digit code is generated and sent to your email.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-sky-400 shrink-0 backdrop-blur-sm shadow-sm">
                  <ShieldCheck className="w-5 h-5" strokeWidth={2.2} />
                </div>
                <div>
                  <span className="text-xs sm:text-sm font-bold text-white tracking-tight block">
                    2. Cryptographic Verification
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Rate-limited and time-bound (10-minute expiry) to prevent brute-force.
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-sky-400 shrink-0 backdrop-blur-sm shadow-sm">
                  <LockKeyhole className="w-5 h-5" strokeWidth={2.2} />
                </div>
                <div>
                  <span className="text-xs sm:text-sm font-bold text-white tracking-tight block">
                    3. Immediate Access
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Update your password and sign in immediately to the IT queue.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer note on left */}
          <IpAttribution variant="dark" className="relative z-10" />
        </div>

        {/* Right Side: Clean White Interactive Recovery Card */}
        <div className="lg:col-span-6 bg-slate-50 flex items-center justify-center p-6 sm:p-8 relative">
          <div className="absolute inset-0 bg-gradient-to-tr from-sky-50/50 via-transparent to-slate-100/50 pointer-events-none" />

          <div className="relative z-10 w-full max-w-[420px]">
            <div className="w-full bg-white rounded-2xl sm:rounded-3xl shadow-xl shadow-slate-900/10 border border-slate-100 p-6 sm:p-8 transition-all animate-fade-in-up">
              {/* STEP 1: ENTER REGISTERED EMAIL */}
              {step === 'email' && (
                <div>
                  {/* Top Center Icon */}
                  <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284c7] shadow-sm mb-3">
                      <KeyRound className="w-6 h-6" strokeWidth={2} />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight">
                      Forgot Password?
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 font-medium">
                      Enter your official JoeHan email to receive a verification OTP
                    </p>
                  </div>

                  {error && (
                    <div className="mt-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Registered Official Email
                      </label>
                      <div className="relative">
                        <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="e.g. firstname.lastname@joehanmarketing.org"
                          className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15 outline-none transition-all"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-[#0f2d59] hover:bg-[#163e77] active:bg-[#0a1f3d] text-white font-semibold text-xs tracking-wide shadow-md shadow-[#0f2d59]/20 hover:shadow-lg hover:shadow-[#0f2d59]/30 transition-all cursor-pointer disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Sending OTP…</span>
                        </>
                      ) : (
                        <>
                          <span>Send Verification OTP</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>

                    <div className="pt-2 text-center">
                      <Link
                        href="/login"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0284c7] transition-colors"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        <span>Return to Sign In</span>
                      </Link>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 2: VERIFY OTP AND SET NEW PASSWORD */}
              {step === 'otp' && (
                <div>
                  <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#0284c7] shadow-sm mb-3">
                      <Lock className="w-6 h-6" strokeWidth={2} />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight">
                      Enter Verification Code
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 font-medium">
                      Enter the 6-digit OTP sent to <strong className="text-slate-700">{email}</strong>
                    </p>
                  </div>

                  {successMsg && (
                    <div className="mt-3.5 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                      <span>{successMsg}</span>
                    </div>
                  )}

                  {error && (
                    <div className="mt-3.5 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-red-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <form onSubmit={handleResetPassword} className="mt-4 space-y-3.5">
                    {/* OTP Input */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold text-slate-700">
                          6-Digit OTP Code
                        </label>
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={resendCooldown > 0 || loading}
                          className="text-[11px] font-semibold text-[#0284c7] hover:text-[#0f2d59] disabled:text-slate-400 disabled:no-underline transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCw className={`w-2.5 h-2.5 ${loading ? 'animate-spin' : ''}`} />
                          <span>
                            {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend OTP'}
                          </span>
                        </button>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        required
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
                        className="w-full h-11 text-center font-mono text-lg font-bold tracking-[0.4em] rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-300 placeholder:tracking-normal focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15 outline-none transition-all"
                      />
                    </div>

                    {/* New Password */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        New Password (min. 8 characters)
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showNewPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Enter new strong password"
                          className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15 outline-none transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-0.5 cursor-pointer"
                          tabIndex={-1}
                          aria-label="Toggle password visibility"
                        >
                          {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm New Password */}
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Confirm New Password
                      </label>
                      <div className="relative">
                        <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type={showConfirmPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter your new password"
                          className="w-full h-10 pl-9 pr-9 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0284c7] focus:ring-2 focus:ring-[#0284c7]/15 outline-none transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-0.5 cursor-pointer"
                          tabIndex={-1}
                          aria-label="Toggle password visibility"
                        >
                          {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || otp.length !== 6 || newPassword.length < 8}
                      className="w-full mt-2 inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-[#0f2d59] hover:bg-[#163e77] active:bg-[#0a1f3d] text-white font-semibold text-xs tracking-wide shadow-md shadow-[#0f2d59]/20 hover:shadow-lg hover:shadow-[#0f2d59]/30 transition-all cursor-pointer disabled:opacity-60"
                    >
                      {loading ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Verifying & Updating…</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Update Password</span>
                        </>
                      )}
                    </button>

                    <div className="pt-2 flex items-center justify-between text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setStep('email');
                          setOtp('');
                          setError(null);
                        }}
                        className="text-slate-500 hover:text-slate-800 text-[11px] font-semibold"
                      >
                        Change email
                      </button>
                      <Link
                        href="/login"
                        className="text-[#0284c7] hover:text-[#0f2d59] text-[11px] font-semibold"
                      >
                        Back to Login
                      </Link>
                    </div>
                  </form>
                </div>
              )}

              {/* STEP 3: SUCCESS CONFIRMATION */}
              {step === 'success' && (
                <div className="text-center py-2 animate-scale-in">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-sm mx-auto mb-4">
                    <CheckCircle2 className="w-8 h-8" strokeWidth={2.2} />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight">
                    Password Reset Complete!
                  </h2>
                  <p className="mt-2 text-xs text-slate-500 font-medium leading-relaxed">
                    Your password has been securely updated. You can now sign in to your IT dashboard using your new credentials.
                  </p>

                  <div className="mt-6">
                    <Link
                      href="/login"
                      className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-[#0f2d59] hover:bg-[#163e77] active:bg-[#0a1f3d] text-white font-semibold text-xs tracking-wide shadow-md shadow-[#0f2d59]/20 hover:shadow-lg hover:shadow-[#0f2d59]/30 transition-all"
                    >
                      <span>Proceed to Sign In</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

