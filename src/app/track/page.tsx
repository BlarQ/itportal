'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Search,
  Clock,
  AlertCircle,
  MessageSquare,
  ShieldCheck,
  Calendar,
  Layers,
} from 'lucide-react';
import { StatusBadge } from '@/components/shared/badges';
import { IpAttribution } from '@/components/shared/ip-attribution';
import { PublicTicketFeedbackCard } from '@/components/public/public-ticket-feedback-card';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { PublicTicketView } from '@/types';

function TrackContent() {
  const searchParams = useSearchParams();
  const initialRef = searchParams.get('ref') || '';

  const [reference, setReference] = useState(initialRef);
  const [verifier, setVerifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [ticket, setTicket] = useState<PublicTicketView | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleTrack(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setTicket(null);
    setLoading(true);

    try {
      const res = await fetch('/api/public/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: reference.trim().toUpperCase(),
          verifier: verifier.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'No matching ticket found. Check your reference ID and verifier.');
        setLoading(false);
        return;
      }

      setTicket(data.ticket);
    } catch {
      setError('A connection error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Search Card */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs p-6 sm:p-8 animate-fade-in-up">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-800 mb-1">
          Verify & Lookup Ticket
        </h2>
        <p className="text-xs text-slate-500 mb-6">
          To protect company privacy and prevent unauthorized access, enter your Ticket Reference ID and the Staff ID or Official Email Address you submitted with.
        </p>

        <form onSubmit={handleTrack} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Ticket Reference ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={reference}
              onChange={(e) => setReference(e.target.value.toUpperCase())}
              placeholder="e.g. IT20261102014501234"
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-slate-900 outline-none uppercase"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Verification Detail <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={verifier}
              onChange={(e) => setVerifier(e.target.value)}
              placeholder="Enter your official email or Staff ID (e.g. JH-EMP-104)"
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none"
            />
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 h-10 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold text-xs shadow-xs transition-colors"
          >
            {loading ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Checking Ticket Status…</span>
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" />
                <span>Find & Track Report</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Ticket Result View */}
      {ticket && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden animate-scale-in">
          <div className="p-6 sm:p-8 border-b border-slate-200 bg-linear-to-b from-slate-50 to-white">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <span className="font-mono text-xs font-semibold text-slate-900 px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md">
                {ticket.reference}
              </span>
              <StatusBadge status={ticket.status} />
            </div>

            <h3 className="text-sm font-semibold text-slate-900">{ticket.title}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-500 font-normal">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                <span>{ticket.category_name}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Submitted {formatRelativeTime(ticket.created_at)}</span>
              </div>
              {ticket.last_public_update && (
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Updated {formatRelativeTime(ticket.last_public_update)}</span>
                </div>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {/* Requester Resolution Feedback Section */}
            <PublicTicketFeedbackCard
              ticket={ticket}
              verifier={verifier}
              onTicketUpdated={(updated) => setTicket(updated)}
            />

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                <span>Public Updates &amp; Feedback History</span>
              </h4>

              {ticket.responses.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-center">
                  <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">No public replies posted yet</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                    Your report is currently in queue. Once an assigned technician or IT lead records a progress update, it will appear here.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {ticket.responses.map((resp, i) => (
                    <div
                      key={i}
                      className={cn(
                        'p-4 rounded-xl border space-y-1.5',
                        resp.is_requester
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-slate-50 border-slate-200'
                      )}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                        <span>{resp.author}</span>
                        <span className="text-xs text-slate-400 font-normal">
                          {formatRelativeTime(resp.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {resp.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
              <p className="flex items-center gap-1.5 font-semibold text-slate-700 mb-1">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>Privacy & Security Notice</span>
              </p>
              <p className="text-xs leading-relaxed">
                Internal IT troubleshooting steps, employee passwords, vendor discussions, and private staff comments are never exposed through public tracking.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PublicTrackPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-xl mx-auto">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>

          <Link
            href="/report"
            className="text-xs font-normal text-emerald-700 hover:text-emerald-800"
          >
            Need to report a new problem? →
          </Link>
        </div>

        <div className="mb-6 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Track Your IT Issue Report
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Check the live status and public updates from the IT department.
          </p>
        </div>

        <Suspense fallback={
          <div className="py-12 text-center text-xs text-slate-500">
            <div className="w-5 h-5 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin mx-auto mb-2" />
            <span>Loading tracking search…</span>
          </div>
        }>
          <TrackContent />
        </Suspense>

        <IpAttribution
          variant="light"
          className="mt-10 pt-4 border-t border-slate-200/80"
        />
      </div>
    </div>
  );
}

