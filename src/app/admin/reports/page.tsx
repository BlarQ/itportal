'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { PortalShell } from '@/components/layout/portal-shell';
import { useWorkspace } from '@/components/providers/workspace-provider';
import {
  Calendar,
  FileDown,
  FolderOpen,
  Hourglass,
  RefreshCw,
  CheckCircle2,
  Clock,
  TrendingUp,
  ChevronDown,
  Check,
  AlertCircle,
} from 'lucide-react';
import { CustomSelect } from '@/components/shared/custom-select';

export default function ReportsPage() {
  const { currentUser, tickets, departments, categories, loading } =
    useWorkspace();

  const [dateRange, setDateRange] = useState<'all' | '7days' | '30days' | 'month'>('all');
  const [dateDropdownOpen, setDateDropdownOpen] = useState(false);
  const [trendRange, setTrendRange] = useState<'7days' | '14days' | '30days'>('7days');
  const [exporting, setExporting] = useState(false);

  // Allow access to Admin, IT Lead, and IT Support
  const isAuthorised =
    currentUser &&
    ['admin', 'it_lead', 'it_support', 'it_specialist'].includes(currentUser.role);

  // Filter tickets by selected date range in real time
  const filteredTickets = useMemo(() => {
    if (dateRange === 'all') return tickets;
    const now = new Date();
    let start = new Date(0);

    if (dateRange === '7days') {
      start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (dateRange === '30days') {
      start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (dateRange === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    return tickets.filter((t) => {
      const d = new Date(t.created_at);
      return d >= start && d <= now;
    });
  }, [tickets, dateRange]);

  // Real-time metric counts strictly from filteredTickets
  const totalLogs = filteredTickets.length;
  const openLogs = filteredTickets.filter((t) => t.status === 'open').length;
  const inProgressLogs = filteredTickets.filter(
    (t) => t.status === 'in_progress' || t.status === 'assigned'
  ).length;
  const resolvedLogs = filteredTickets.filter(
    (t) => t.status === 'resolved' || t.status === 'closed'
  ).length;
  const resolutionRate = totalLogs > 0 ? Math.round((resolvedLogs / totalLogs) * 100) : 0;

  // Real-time Average Resolution Time calculation
  const resolvedTickets = useMemo(() => {
    return filteredTickets.filter(
      (t) => (t.status === 'resolved' || t.status === 'closed') && (t.resolved_at || t.updated_at)
    );
  }, [filteredTickets]);

  const avgResolutionTime = useMemo(() => {
    if (resolvedTickets.length === 0) return '0m';
    const totalMs = resolvedTickets.reduce((sum, t) => {
      const end = new Date(t.resolved_at || t.updated_at).getTime();
      const start = new Date(t.created_at).getTime();
      return sum + Math.max(0, end - start);
    }, 0);
    const avgMs = totalMs / resolvedTickets.length;
    const mins = Math.round(avgMs / (1000 * 60));
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours > 0) {
      return `${hours}h ${remMins}m`;
    }
    return `${Math.max(1, remMins)}m`;
  }, [resolvedTickets]);

  // Real-time Category Breakdown strictly from tickets
  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredTickets.forEach((t) => {
      const cat = t.category_name?.trim() || 'Others';
      counts[cat] = (counts[cat] || 0) + 1;
    });

    const palette = ['#14532d', '#15803d', '#10b981', '#34d399', '#86efac', '#bbf7d0', '#cbd5e1'];

    // If categories are registered in system, list active ones, prioritized by ticket counts
    if (categories && categories.length > 0) {
      const allCatNames = Array.from(
        new Set([...categories.map((c) => c.name), ...Object.keys(counts)])
      );
      return allCatNames
        .map((name, idx) => ({
          name,
          count: counts[name] || 0,
          color: palette[idx % palette.length],
        }))
        .filter((c) => c.count > 0 || totalLogs === 0)
        .sort((a, b) => b.count - a.count);
    }

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return entries.map(([name, count], idx) => ({
      name,
      count,
      color: palette[idx % palette.length],
    }));
  }, [filteredTickets, categories, totalLogs]);

  // Real-time Department Breakdown strictly from tickets
  const departmentData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredTickets.forEach((t) => {
      const d = t.department_name?.trim() || 'Others';
      counts[d] = (counts[d] || 0) + 1;
    });

    const palette = ['#14532d', '#16a34a', '#22c55e', '#4ade80', '#86efac', '#bbf7d0', '#64748b'];

    if (departments && departments.length > 0) {
      const allDeptNames = Array.from(
        new Set([...departments.map((d) => d.name), ...Object.keys(counts)])
      );
      return allDeptNames
        .map((name, idx) => ({
          name,
          count: counts[name] || 0,
          color: palette[idx % palette.length],
        }))
        .sort((a, b) => b.count - a.count);
    }

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return entries.map(([name, count], idx) => ({
      name,
      count,
      color: palette[idx % palette.length],
    }));
  }, [filteredTickets, departments]);

  const maxDeptCount = useMemo(() => {
    return Math.max(1, ...departmentData.map((d) => d.count));
  }, [departmentData]);

  // Real-time Logs Trend Points (Past 7, 14, or 30 days)
  const { trendPoints, maxTrendVal, yTicks } = useMemo(() => {
    const numDays = trendRange === '30days' ? 30 : trendRange === '14days' ? 14 : 7;
    const pts: { date: string; fullDate: string; value: number }[] = [];

    // Base end date on latest ticket date or today
    let refDate = new Date();
    if (tickets.length > 0) {
      const dates = tickets.map((t) => new Date(t.created_at).getTime());
      const maxTicketTime = Math.max(...dates);
      if (maxTicketTime > refDate.getTime()) {
        refDate = new Date(maxTicketTime);
      }
    }

    for (let i = numDays - 1; i >= 0; i--) {
      const day = new Date(refDate);
      day.setDate(refDate.getDate() - i);

      const dayStr = day.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });

      // Count tickets created on this calendar day
      const count = tickets.filter((t) => {
        const ticketDate = new Date(t.created_at);
        return (
          ticketDate.getFullYear() === day.getFullYear() &&
          ticketDate.getMonth() === day.getMonth() &&
          ticketDate.getDate() === day.getDate()
        );
      }).length;

      pts.push({
        date: dayStr,
        fullDate: day.toISOString().slice(0, 10),
        value: count,
      });
    }

    const maxCount = Math.max(...pts.map((p) => p.value), 0);
    let maxVal = 5;
    let ticks = [0, 1, 2, 3, 4, 5];

    if (maxCount <= 5) {
      maxVal = 5;
      ticks = [0, 1, 2, 3, 4, 5];
    } else if (maxCount <= 10) {
      maxVal = 10;
      ticks = [0, 2, 4, 6, 8, 10];
    } else if (maxCount <= 25) {
      maxVal = 25;
      ticks = [0, 5, 10, 15, 20, 25];
    } else {
      maxVal = Math.ceil(maxCount * 1.2);
      const step = Math.ceil(maxVal / 5);
      ticks = [0, step, step * 2, step * 3, step * 4, step * 5];
      maxVal = step * 5;
    }

    return { trendPoints: pts, maxTrendVal: maxVal, yTicks: ticks };
  }, [tickets, trendRange]);

  // SVG Chart path calculation
  const chartW = 540;
  const chartH = 140;
  const chartPadLeft = 35;
  const chartPadBottom = 24;
  const chartPadTop = 15;
  const chartPadRight = 20;

  const innerW = chartW - chartPadLeft - chartPadRight;
  const innerH = chartH - chartPadTop - chartPadBottom;

  const pointsCoords = trendPoints.map((pt, idx) => {
    const x = chartPadLeft + (idx / Math.max(1, trendPoints.length - 1)) * innerW;
    const y = chartPadTop + innerH - (pt.value / maxTrendVal) * innerH;
    return { x, y, ...pt };
  });

  // Build smooth bezier curve
  function buildSmoothCurve(pts: { x: number; y: number }[]) {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i === 0 ? 0 : i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return d;
  }

  const curveLine = buildSmoothCurve(pointsCoords);
  const areaPath =
    pointsCoords.length > 0
      ? `${curveLine} L ${pointsCoords[pointsCoords.length - 1].x} ${chartPadTop + innerH} L ${pointsCoords[0].x} ${chartPadTop + innerH} Z`
      : '';

  // Donut Category Math (viewBox 100x100, r=36, circ=226.195)
  const donutCirc = 226.195;
  const categorySlices = useMemo(() => {
    return categoryData.map((cat, idx, arr) => {
      const pct = totalLogs > 0 ? (cat.count / totalLogs) * 100 : 0;
      const strokeLen = (pct / 100) * donutCirc;
      const previousTotal = arr
        .slice(0, idx)
        .reduce((sum, prev) => sum + (totalLogs > 0 ? (prev.count / totalLogs) * donutCirc : 0), 0);
      const offset = -previousTotal;
      return {
        ...cat,
        pct: Math.round(pct),
        strokeLen,
        offset,
      };
    });
  }, [categoryData, totalLogs]);

  // Resolution Rate Donut Gauge Math (r=36, circ=226.195)
  const gaugeCirc = 226.195;
  const gaugeStroke = (resolutionRate / 100) * gaugeCirc;

  // Handle Export Report (CSV)
  function handleExportReport() {
    setExporting(true);
    try {
      const rows = [
        ['JoeHan GRP Logger - Real-Time Performance Report'],
        ['Generated Date', new Date().toLocaleString()],
        ['Period Filter', dateRange === 'all' ? 'All Time' : dateRange],
        [],
        ['SUMMARY METRICS'],
        ['Metric', 'Value'],
        ['Total Logs', totalLogs],
        ['Open Logs', openLogs],
        ['In Progress', inProgressLogs],
        ['Resolved Logs', resolvedLogs],
        ['Average Resolution Time', avgResolutionTime],
        ['Resolution Rate', `${resolutionRate}%`],
        [],
        ['LOGS BY CATEGORY'],
        ['Category', 'Count', 'Percentage'],
        ...categorySlices.map((c) => [c.name, c.count, `${c.pct}%`]),
        [],
        ['LOGS BY DEPARTMENT'],
        ['Department', 'Count'],
        ...departmentData.map((d) => [d.name, d.count]),
      ];

      const csvContent =
        'data:text/csv;charset=utf-8,' +
        rows.map((r) => r.map((cell) => `"${cell}"`).join(',')).join('\n');

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute(
        'download',
        `JoeHan_Reports_${new Date().toISOString().slice(0, 10)}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // ignore
    } finally {
      setTimeout(() => setExporting(false), 800);
    }
  }

  if (loading) {
    return (
      <PortalShell
        section="it"
        title="Reports"
        subtitle="Analyse log activities, resolution performance and trends."
        fitScreen
      >
        <div className="h-full flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
        </div>
      </PortalShell>
    );
  }

  if (!isAuthorised) {
    return (
      <PortalShell
        section="it"
        title="Reports — Access Required"
        subtitle="Reports & analytics are restricted to authorized personnel."
        fitScreen
      >
        <div className="max-w-md mx-auto bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
          <p className="text-xs text-slate-500">
            Reports & Analytics are available for IT Personnel and System Administrators.
          </p>
          <div className="pt-2">
            <Link
              href="/it"
              className="inline-flex items-center px-4 py-2 rounded-xl bg-[#0f2d59] text-white text-xs font-semibold hover:bg-[#163e77] transition-all cursor-pointer"
            >
              Return to IT Queue
            </Link>
          </div>
        </div>
      </PortalShell>
    );
  }

  const portalSection = currentUser?.role === 'admin' ? 'admin' : 'it';

  const dateRangeLabel =
    dateRange === 'all'
      ? 'All Time'
      : dateRange === '7days'
        ? 'Last 7 Days'
        : dateRange === '30days'
          ? 'Last 30 Days'
          : 'This Month';

  return (
    <PortalShell
      section={portalSection}
      title="Reports"
      subtitle="Analyse log activities, resolution performance and trends."
      fitScreen
      headerActions={
        <div className="flex items-center gap-2.5">
          {/* Date Range Picker Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setDateDropdownOpen((prev) => !prev)}
              className="h-9 px-3.5 rounded-lg border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>{dateRangeLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1" />
            </button>

            {dateDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setDateDropdownOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-52 bg-white rounded-xl border border-slate-200 shadow-xl z-40 py-1.5 origin-top-right animate-pop">
                  <button
                    type="button"
                    onClick={() => {
                      setDateRange('all');
                      setDateDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center justify-between ${dateRange === 'all' ? 'text-emerald-700 font-bold bg-emerald-50/50' : 'text-slate-700'
                      }`}
                  >
                    <span>All Time</span>
                    {dateRange === 'all' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDateRange('7days');
                      setDateDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center justify-between ${dateRange === '7days' ? 'text-emerald-700 font-bold bg-emerald-50/50' : 'text-slate-700'
                      }`}
                  >
                    <span>Last 7 Days</span>
                    {dateRange === '7days' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDateRange('30days');
                      setDateDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center justify-between ${dateRange === '30days' ? 'text-emerald-700 font-bold bg-emerald-50/50' : 'text-slate-700'
                      }`}
                  >
                    <span>Last 30 Days</span>
                    {dateRange === '30days' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDateRange('month');
                      setDateDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center justify-between ${dateRange === 'month' ? 'text-emerald-700 font-bold bg-emerald-50/50' : 'text-slate-700'
                      }`}
                  >
                    <span>This Month</span>
                    {dateRange === 'month' && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Export Report Action Button */}
          <button
            type="button"
            onClick={handleExportReport}
            disabled={exporting}
            className="h-9 px-4 rounded-lg bg-[#0e4823] hover:bg-[#125c2c] active:bg-[#093318] text-white text-xs font-semibold flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-75"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{exporting ? 'Exporting...' : 'Export Report'}</span>
          </button>
        </div>
      }
    >
      <div className="min-h-full flex flex-col justify-between gap-3">
        {/* ROW 1: 5 KPI Stat Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 shrink-0 stagger-children">
          {/* Card 1: Total Logs */}
          <div className="bg-[#eef8f2] border border-[#d2edd9] rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#d8f2df] flex items-center justify-center text-[#15803d] shrink-0">
              <FolderOpen className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-600 truncate">
                Total Logs
              </span>
              <span className="block text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight leading-tight">
                {totalLogs}
              </span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 mt-0.5 truncate">
                <TrendingUp className="w-3 h-3 inline-block" />
                <span>{totalLogs > 0 ? 'Active in system' : 'No logs'}</span>
              </span>
            </div>
          </div>

          {/* Card 2: Open */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <Hourglass className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-600 truncate">
                Open
              </span>
              <span className="block text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight leading-tight">
                {openLogs}
              </span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 mt-0.5 truncate">
                <span>{openLogs > 0 ? 'Awaiting action' : 'Queue clear'}</span>
              </span>
            </div>
          </div>

          {/* Card 3: In Progress */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#d8f2df] flex items-center justify-center text-[#15803d] shrink-0">
              <RefreshCw className="w-4 h-4" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-600 truncate">
                In Progress
              </span>
              <span className="block text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight leading-tight">
                {inProgressLogs}
              </span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 mt-0.5 truncate">
                <span>{inProgressLogs > 0 ? 'Being treated' : 'None active'}</span>
              </span>
            </div>
          </div>

          {/* Card 4: Resolved */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#d8f2df] flex items-center justify-center text-[#15803d] shrink-0">
              <CheckCircle2 className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-600 truncate">
                Resolved
              </span>
              <span className="block text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight leading-tight">
                {resolvedLogs}
              </span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 mt-0.5 truncate">
                <span>{resolutionRate}% resolved</span>
              </span>
            </div>
          </div>

          {/* Card 5: Avg. Resolution Time */}
          <div className="bg-white border border-slate-200/80 rounded-xl p-3 sm:p-3.5 flex items-center gap-3 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <Clock className="w-5 h-5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-slate-600 truncate">
                Avg. Resolution Time
              </span>
              <span className="block text-xl sm:text-2xl font-extrabold text-[#0a192f] tracking-tight leading-tight">
                {avgResolutionTime}
              </span>
              <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500 mt-0.5 truncate">
                <span>{resolvedLogs > 0 ? 'Calculated average' : 'No resolved logs'}</span>
              </span>
            </div>
          </div>
        </div>

        {/* ROW 2: Middle Split (Logs Trend on Left, Logs by Category on Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 flex-1 stagger-children">
          {/* Left: Logs Trend (7 cols) */}
          <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2 shrink-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-[#0a192f] tracking-tight">
                  Logs Trend
                </h2>
                <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
                  (Daily submissions)
                </span>
              </div>
              <CustomSelect
                value={trendRange}
                onChange={(e) => setTrendRange(e.target.value as '7days' | '14days' | '30days')}
                className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 outline-none cursor-pointer"
              >
                <option value="7days">Last 7 Days</option>
                <option value="14days">Last 14 Days</option>
                <option value="30days">Last 30 Days</option>
              </CustomSelect>
            </div>

            {/* SVG Spline Trend Chart with Real-time Data */}
            <div className="flex-1 w-full flex items-center justify-center min-h-[120px]">
              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                className="w-full h-full max-h-[170px] overflow-visible"
              >
                <defs>
                  <linearGradient id="trendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Real Y Axis grid lines & labels */}
                {yTicks.map((val) => {
                  const y = chartPadTop + innerH - (val / maxTrendVal) * innerH;
                  return (
                    <g key={val}>
                      <line
                        x1={chartPadLeft}
                        y1={y}
                        x2={chartW - chartPadRight}
                        y2={y}
                        stroke="#f1f5f9"
                        strokeWidth="1"
                      />
                      <text
                        x={chartPadLeft - 8}
                        y={y + 3}
                        textAnchor="end"
                        className="text-[9px] fill-slate-400 font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Real X Axis Date labels */}
                {pointsCoords.map((pt, idx) => {
                  // Skip every other label on dense 30-day view
                  if (trendRange === '30days' && idx % 3 !== 0 && idx !== pointsCoords.length - 1) {
                    return null;
                  }
                  return (
                    <text
                      key={pt.date}
                      x={pt.x}
                      y={chartH - 4}
                      textAnchor="middle"
                      className="text-[9px] fill-slate-500 font-medium"
                    >
                      {pt.date}
                    </text>
                  );
                })}

                {/* Gradient Area Fill */}
                {areaPath && <path d={areaPath} fill="url(#trendGradient)" />}

                {/* Green Smooth Spline Curve */}
                {curveLine && (
                  <path
                    d={curveLine}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Real Data Vertex Dots */}
                {pointsCoords.map((pt) => (
                  <circle
                    key={pt.date}
                    cx={pt.x}
                    cy={pt.y}
                    r={pt.value > 0 ? '4.5' : '3'}
                    fill={pt.value > 0 ? '#10b981' : '#ffffff'}
                    stroke="#10b981"
                    strokeWidth="2"
                    className="transition-transform hover:scale-125 cursor-pointer"
                  >
                    <title>{`${pt.date}: ${pt.value} log${pt.value === 1 ? '' : 's'}`}</title>
                  </circle>
                ))}
              </svg>
            </div>
          </div>

          {/* Right: Logs by Category (5 cols) */}
          <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 flex flex-col justify-between">
            <h2 className="text-sm font-extrabold text-[#0a192f] tracking-tight mb-2 shrink-0">
              Logs by Category
            </h2>

            <div className="flex items-center justify-between gap-4 flex-1 min-h-[120px]">
              {/* SVG Donut Chart with Category Segments */}
              <div className="relative w-28 h-28 shrink-0 mx-auto">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="36"
                    stroke="#f1f5f9"
                    strokeWidth="12"
                    fill="transparent"
                  />
                  {categorySlices.map((slice) =>
                    slice.strokeLen > 0 ? (
                      <circle
                        key={slice.name}
                        cx="50"
                        cy="50"
                        r="36"
                        stroke={slice.color}
                        strokeWidth="12"
                        fill="transparent"
                        strokeDasharray={`${slice.strokeLen} ${donutCirc - slice.strokeLen}`}
                        strokeDashoffset={slice.offset}
                        className="transition-all duration-500"
                      />
                    ) : null
                  )}
                </svg>

                {/* Center Counter */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-lg font-extrabold text-[#0a192f] leading-none">
                    {totalLogs}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium mt-0.5">
                    Logs
                  </span>
                </div>
              </div>

              {/* Legend strictly from real data */}
              <div className="space-y-1.5 flex-1 min-w-0 pr-1 max-h-[140px] overflow-y-auto">
                {categorySlices.length === 0 || totalLogs === 0 ? (
                  <p className="text-xs text-slate-400 italic">No logs recorded for this period.</p>
                ) : (
                  categorySlices.map((cat) => (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="text-slate-700 font-medium text-[11px] truncate">
                          {cat.name}
                        </span>
                      </div>
                      <span className="font-semibold text-slate-900 text-[11px] shrink-0 font-mono">
                        {cat.count}{' '}
                        <span className="text-slate-400 font-normal">({cat.pct}%)</span>
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ROW 3: Bottom Split (Logs by Department on Left, Resolution Performance on Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 flex-1 stagger-children">
          {/* Left: Logs by Department (7 cols) */}
          <div className="lg:col-span-7 bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 flex flex-col justify-between">
            <h2 className="text-sm font-extrabold text-[#0a192f] tracking-tight mb-2 shrink-0">
              Logs by Department
            </h2>

            <div className="space-y-2 flex-1 justify-center flex flex-col min-h-0 overflow-y-auto">
              {departmentData.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No department data recorded.</p>
              ) : (
                departmentData.slice(0, 6).map((dept) => {
                  const widthPct =
                    totalLogs > 0 && dept.count > 0
                      ? Math.min(100, Math.round((dept.count / maxDeptCount) * 100))
                      : 0;
                  return (
                    <div
                      key={dept.name}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      {/* Department Name */}
                      <span className="w-28 text-[11.5px] font-semibold text-slate-700 truncate" title={dept.name}>
                        {dept.name}
                      </span>

                      {/* Real Progress Bar */}
                      <div className="flex-1 h-3.5 bg-slate-100/70 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: dept.count > 0 ? `${Math.max(6, widthPct)}%` : '0%',
                            backgroundColor: dept.color,
                          }}
                        />
                      </div>

                      {/* Real Count */}
                      <span className="w-8 text-right font-bold text-slate-900 text-xs font-mono">
                        {dept.count}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Resolution Performance (5 cols) */}
          <div className="lg:col-span-5 bg-white border border-slate-200/80 rounded-xl shadow-sm p-4 flex flex-col justify-between">
            <h2 className="text-sm font-extrabold text-[#0a192f] tracking-tight mb-2 shrink-0">
              Resolution Performance
            </h2>

            <div className="flex items-center justify-between gap-4 flex-1 min-h-[120px]">
              {/* Circular Gauge Ring */}
              <div className="relative w-28 h-28 shrink-0 mx-auto">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle
                    cx="50"
                    cy="50"
                    r="36"
                    stroke="#f1f5f9"
                    strokeWidth="11"
                    fill="transparent"
                  />
                  {gaugeStroke > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r="36"
                      stroke="#15803d"
                      strokeWidth="11"
                      fill="transparent"
                      strokeDasharray={`${gaugeStroke} ${gaugeCirc - gaugeStroke}`}
                      strokeLinecap="round"
                      className="transition-all duration-700"
                    />
                  )}
                </svg>

                {/* Center Gauge Text */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-lg font-extrabold text-[#0a192f] leading-none">
                    {resolutionRate}%
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium mt-0.5">
                    Resolved
                  </span>
                </div>
              </div>

              {/* 3 Real-time Metric Rows */}
              <div className="space-y-3 flex-1 min-w-0 pr-1">
                {/* Metric 1: Resolved Logs */}
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4" strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-extrabold text-[#0a192f] leading-tight font-mono">
                      {resolvedLogs}
                    </span>
                    <span className="block text-[11px] text-slate-500 font-medium truncate">
                      Resolved Logs
                    </span>
                  </div>
                </div>

                {/* Metric 2: Avg. Resolution Time */}
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-extrabold text-[#0a192f] leading-tight font-mono">
                      {avgResolutionTime}
                    </span>
                    <span className="block text-[11px] text-slate-500 font-medium truncate">
                      Avg. Resolution Time
                    </span>
                  </div>
                </div>

                {/* Metric 3: Resolution Rate */}
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" strokeWidth={2.5} />
                  </div>
                  <div className="min-w-0">
                    <span className="block text-sm font-extrabold text-[#0a192f] leading-tight font-mono">
                      {resolutionRate}%
                    </span>
                    <span className="block text-[11px] text-slate-500 font-medium truncate">
                      Resolution Rate
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PortalShell>
  );
}
