'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Send,
  Star,
  ThumbsUp,
} from 'lucide-react';
import { cn, formatRelativeTime } from '@/lib/utils';
import type { PublicTicketView } from '@/types';

export function PublicTicketFeedbackCard({
  ticket,
  verifier,
  onTicketUpdated,
  compact = false,
}: {
  ticket: PublicTicketView;
  verifier: string;
  onTicketUpdated: (updated: PublicTicketView) => void;
  compact?: boolean;
}) {
  const [outcome, setOutcome] = useState<'resolved' | 'reopen'>('resolved');
  const [rating, setRating] = useState<number>(5);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSubmitFeedback(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (outcome === 'reopen' && feedback.trim().length < 5) {
      setError('Please describe what still needs attention (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/track/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reference: ticket.reference,
          verifier: verifier.trim(),
          outcome,
          rating: outcome === 'resolved' ? rating : undefined,
          feedback: feedback.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit feedback. Please try again.');
        return;
      }

      setFeedback('');
      setSuccessMessage(
        data.message || 'Your feedback has been recorded and shared with IT Support.'
      );
      if (data.ticket) {
        onTicketUpdated(data.ticket as PublicTicketView);
      }
    } catch {
      setError('A connection error occurred while submitting your feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  // Show freshly recorded feedback confirmation (e.g. immediately after reopening or confirming)
  if (successMessage && !ticket.can_submit_feedback) {
    return (
      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1.5">
        <div className="flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <p className="font-semibold leading-snug">{successMessage}</p>
        </div>
        {ticket.requester_feedback && (
          <p className="text-xs font-normal text-emerald-800 pl-6 whitespace-pre-line">
            &ldquo;{ticket.requester_feedback}&rdquo;
          </p>
        )}
      </div>
    );
  }

  // Already confirmed resolution feedback
  if (ticket.requester_confirmed_resolved) {
    return (
      <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Your Resolution Feedback Recorded</span>
          </span>
          {ticket.requester_feedback_rating && (
            <span className="inline-flex items-center gap-0.5 text-amber-600 font-semibold">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star
                  key={idx}
                  className={cn(
                    'w-3 h-3',
                    idx < (ticket.requester_feedback_rating || 0)
                      ? 'fill-amber-400 text-amber-500'
                      : 'text-slate-300'
                  )}
                />
              ))}
              <span className="ml-1 text-xs text-slate-600">
                {ticket.requester_feedback_rating}/5
              </span>
            </span>
          )}
        </div>
        {ticket.requester_feedback && (
          <p className="text-xs font-normal text-emerald-900 leading-relaxed whitespace-pre-line">
            {ticket.requester_feedback}
          </p>
        )}
        {ticket.requester_feedback_at && (
          <p className="text-xs font-normal text-emerald-700">
            Submitted {formatRelativeTime(ticket.requester_feedback_at)}
          </p>
        )}
      </div>
    );
  }

  // Closed log without feedback
  if (ticket.status === 'closed') {
    return (
      <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-600">
        <span className="font-semibold text-slate-800">This log has been closed.</span>{' '}
        Feedback is no longer open for this ticket. If the issue happens again, please log a new
        report.
      </div>
    );
  }

  // Active feedback form for Resolved logs
  if (!ticket.can_submit_feedback) {
    return null;
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3',
        compact ? 'p-3' : 'p-4 sm:p-5'
      )}
    >
      <div className="space-y-1">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
          <ThumbsUp className="w-3.5 h-3.5 text-emerald-700" />
          <span>Resolution Feedback</span>
        </h4>
        <p className="text-xs font-normal text-slate-600 leading-relaxed">
          IT Support has marked this log as <strong>Resolved</strong>. Confirm below or share your
          feedback. If no feedback is received after 30 minutes, IT may mark this log as Closed.
        </p>
      </div>

      {/* Outcome Choice */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setOutcome('resolved');
            setError(null);
          }}
          className={cn(
            'flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer',
            outcome === 'resolved'
              ? 'border-emerald-700 bg-emerald-700 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          )}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Issue Resolved</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOutcome('reopen');
            setError(null);
          }}
          className={cn(
            'flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer',
            outcome === 'reopen'
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          )}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Still Having Issue</span>
        </button>
      </div>

      <form onSubmit={handleSubmitFeedback} className="space-y-2.5">
        {outcome === 'resolved' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-200">
            <span className="text-xs font-semibold text-slate-700">Rate IT Support</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-0.5 cursor-pointer"
                  aria-label={`Rate ${star} out of 5`}
                >
                  <Star
                    className={cn(
                      'w-4 h-4 transition-colors',
                      star <= rating
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-slate-300 hover:text-amber-400'
                    )}
                  />
                </button>
              ))}
              <span className="ml-1 text-xs font-mono font-semibold text-slate-600">
                {rating}/5
              </span>
            </div>
          </div>
        )}

        <div>
          <textarea
            rows={compact ? 2 : 3}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            required={outcome === 'reopen'}
            placeholder={
              outcome === 'resolved'
                ? 'Optional: leave a quick comment or feedback for IT Support…'
                : 'Describe what is still not working so IT Support can reopen and assist you…'
            }
            className="w-full p-2.5 rounded-lg border border-slate-300 bg-white text-xs font-normal text-slate-900 placeholder:text-slate-400 focus:border-slate-900 outline-none resize-none"
          />
        </div>

        {error && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={cn(
            'w-full inline-flex items-center justify-center gap-1.5 py-2 px-3.5 rounded-lg text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50',
            outcome === 'resolved'
              ? 'bg-emerald-700 hover:bg-emerald-800'
              : 'bg-amber-600 hover:bg-amber-700'
          )}
        >
          {submitting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Submitting Feedback…</span>
            </>
          ) : (
            <>
              <Send className="w-3.5 h-3.5" />
              <span>
                {outcome === 'resolved'
                  ? 'Confirm Resolved & Submit Feedback'
                  : 'Reopen Log & Send Feedback'}
              </span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
