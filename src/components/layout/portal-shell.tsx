'use client';

/*!
 * @license Proprietary — Copyright (c) 2026 Adedamola Ogunlala <collinsogunlala@gmail.com>. All rights reserved.
 * Built to support the IT team at JoeHan Network Marketing LTD. Not transferable to JoeHan; permitted for internal use by JoeHan only.
 */

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ChevronDown,
  FileText,
  FolderKanban,
  HardDrive,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Settings,
  Sliders,
  UserCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useWorkspace } from '@/components/providers/workspace-provider';
import { RoleBadge } from '@/components/shared/badges';
import { IpAttribution } from '@/components/shared/ip-attribution';
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/actions/tickets';
import { cn, formatRelativeTime, getInitials } from '@/lib/utils';

export type PortalSection = 'it' | 'admin';

interface NavLinkItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  exact?: boolean;
}

export function PortalShell({
  section: _section,
  title,
  subtitle,
  headerActions,
  fitScreen = false,
  children,
}: {
  section?: PortalSection;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  fitScreen?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    currentUser,
    currentPersonnel,
    tickets,
    notifications,
    loading,
    refreshWorkspace,
    signOut,
  } = useWorkspace();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [quickRefQuery, setQuickRefQuery] = useState('');

  // Navigation badge counts
  const unassignedCount = tickets.filter(
    (t) => !t.assigned_personnel_id && !['resolved', 'closed'].includes(t.status)
  ).length;
  const myAssignedCount = currentPersonnel
    ? tickets.filter(
      (t) =>
        t.assigned_personnel_id === currentPersonnel.id &&
        !['resolved', 'closed'].includes(t.status)
    ).length
    : 0;
  const unreadNotifs = notifications.filter((n) => !n.is_read);

  const navSections = [
    {
      title: 'Operations',
      items: [
        { href: '/it', label: 'Dashboard', icon: LayoutDashboard, exact: true },
        {
          href: '/it/queue',
          label: 'Logs',
          icon: FileText,
          badge: unassignedCount || undefined,
        },
        {
          href: '/it/assigned',
          label: 'In Progress',
          icon: RefreshCw,
          badge: myAssignedCount || undefined,
        },
        { href: '/it/reports', label: 'Reports', icon: BarChart3 },
      ],
    },
    {
      title: 'Administration',
      items: [
        { href: '/admin', label: 'Admin Overview', icon: LayoutDashboard, exact: true },
        { href: '/admin/personnel', label: 'IT Personnel Directory', icon: UserCheck },
        { href: '/admin/users', label: 'User & Role Management', icon: UserCog },
        ...(currentUser?.role === 'admin'
          ? [{ href: '/admin/organizations', label: 'Clients & Organizations', icon: Briefcase }]
          : []),
        { href: '/admin/departments', label: 'Departments', icon: Building2 },
        { href: '/admin/categories', label: 'Categories & Priorities', icon: FolderKanban },
        { href: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3 },
        { href: '/admin/audit', label: 'Activity & Audit Logs', icon: Activity },
        ...(currentUser?.role === 'admin'
          ? [{ href: '/admin/cleanup', label: 'Storage & Cleanup', icon: HardDrive }]
          : []),
        { href: '/admin/settings', label: 'System Settings', icon: Sliders },
      ],
    },
  ];

  function isLinkActive(item: NavLinkItem) {
    if (item.label === 'Reports') {
      return pathname === '/it/reports' || pathname.startsWith('/it/reports/');
    }
    if (item.label === 'Reports & Analytics') {
      return pathname === '/admin/reports' || pathname.startsWith('/admin/reports/');
    }
    if (item.label === 'Dashboard') {
      return pathname === '/it';
    }
    if (item.label === 'Admin Overview') {
      return pathname === '/admin';
    }
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  function handleQuickReferenceSearch(e: React.FormEvent) {
    e.preventDefault();
    const query = quickRefQuery.trim().toUpperCase();
    if (!query) return;

    const match = tickets.find(
      (t) =>
        t.reference.toUpperCase() === query ||
        t.reference.toUpperCase().includes(query)
    );
    if (match) {
      setQuickRefQuery('');
      router.push(`/it/tickets/${match.id}`);
    } else {
      router.push(`/it/queue?search=${encodeURIComponent(query)}`);
    }
  }

  async function handleSignOut() {
    setProfileMenuOpen(false);
    await signOut();
    router.push('/login');
  }

  async function handleMarkAllNotifications() {
    await markAllNotificationsReadAction();
    await refreshWorkspace();
  }

  async function handleNotificationClick(n: { id: string; is_read: boolean; ticket_id?: string | null }) {
    if (!n.is_read) {
      await markNotificationReadAction(n.id);
      await refreshWorkspace();
    }
    setNotifOpen(false);
    if (n.ticket_id) {
      router.push(`/it/tickets/${n.ticket_id}`);
    }
  }

  return (
    <div className="bg-[#f8fafc] text-slate-900 flex h-screen w-screen overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/60 lg:hidden animate-fade-in"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Fixed Sidebar */}
      <aside
        className={cn(
          'fixed top-0 left-0 bottom-0 z-40 w-64 h-screen bg-[#07172f] text-slate-300 flex flex-col border-r border-slate-800/80 overflow-hidden transition-transform duration-200',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Header */}
            <div className="shrink-0 px-4 py-3 flex items-center justify-between border-b border-white/10">
              <Link href="/it" className="flex items-center gap-2.5 group">
                <Image
                  src="/joehan-logo.png"
                  alt="JoeHan Logo"
                  width={30}
                  height={30}
                  className="h-7 w-auto object-contain brightness-110 drop-shadow-sm"
                  priority
                />
                <div className="flex flex-col">
                  <span className="text-sm font-semibold tracking-tight text-white leading-none">
                    JoeHan
                  </span>
                    <span className="text-xs font-normal text-sky-400 tracking-wide mt-0.5 leading-tight">
                      IT Support Desk
                    </span>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="lg:hidden text-slate-400 hover:text-white p-1"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

              {/* Primary Navigation Links */}
              <nav className="flex-1 min-h-0 overflow-y-auto sidebar-scroll px-2.5 py-2 space-y-2">
                {navSections.map((group, groupIdx) => (
                    <div key={group.title} className="space-y-0.5">
                      <div
                        className={cn(
                  'px-3 pb-0.5 text-xs font-semibold uppercase tracking-wider text-slate-400/80 leading-tight',
                          groupIdx > 0 && 'pt-2 border-t border-white/10'
                        )}
                      >
                        {group.title}
                      </div>
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = isLinkActive(item);
                        return (
                          <Link
                            key={`${group.title}-${item.href}`}
                            href={item.href}
                            onClick={() => setMobileMenuOpen(false)}
                            className={cn(
                              'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs leading-tight transition-all',
                              active
                                ? 'bg-[#0f2d59] border border-sky-500/30 text-white font-semibold shadow-sm'
                                : 'text-slate-400 hover:text-white hover:bg-white/5 hover:translate-x-0.5 font-normal'
                            )}
                          >
                            <Icon
                              className={cn(
                                'w-3.5 h-3.5 shrink-0',
                                active ? 'text-sky-400' : 'text-slate-400'
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                            {typeof item.badge === 'number' && item.badge > 0 && (
                              <span
                                className="ml-auto text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500 text-white leading-none animate-pop"
                              >
                                {item.badge}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
          ))}
                  </nav>

        {/* Sidebar Attribution & IP Notice */ }
                  < IpAttribution variant = "sidebar" className = "shrink-0 mt-auto" />
      </aside>

              {/* Main Content Area */}
              <div className="flex-1 flex flex-col min-w-0 lg:ml-64 h-screen overflow-y-auto">
                {/* Topbar matching mockup */}
                <header className="sticky top-0 z-20 min-h-14 py-2 shrink-0 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between gap-4 animate-fade-in-down">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(true)}
                      className="lg:hidden p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                      aria-label="Open navigation"
                    >
                      <Menu className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <h1 className="text-2xl leading-tight font-semibold text-[#0a192f] tracking-tight truncate">
                        {title}
                      </h1>
                      {subtitle && (
                        <p className="text-xs text-slate-500 font-normal truncate mt-0.5">
                          {subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {headerActions}

                    {/* Quick Reference Lookup */}
                    <form
                      onSubmit={handleQuickReferenceSearch}
                      className="hidden xl:flex items-center bg-slate-50 border border-slate-200 rounded-full px-3 h-9 w-52 focus-within:border-[#0284c7] focus-within:bg-white transition-all"
                    >
                      <Search className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-2" />
                      <input
                        type="text"
                        value={quickRefQuery}
                        onChange={(e) => setQuickRefQuery(e.target.value)}
                        placeholder="Log ID..."
                        className="bg-transparent border-0 outline-none text-xs text-slate-800 placeholder:text-slate-400 w-full font-mono uppercase"
                      />
                    </form>

                    {/* Notifications */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen((prev) => !prev);
                          setProfileMenuOpen(false);
                        }}
                        className="w-9 h-9 rounded-full border border-slate-200/80 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors relative cursor-pointer"
                        title="Notifications"
                      >
                        <Bell className="w-4 h-4" />
                        {unreadNotifs.length > 0 && (
                          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-white animate-pulse" />
                        )}
                      </button>

                      {notifOpen && (
                        <>
                          <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                          <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl z-40 py-3 origin-top-right animate-pop">
                            <div className="px-4 pb-2 border-b border-slate-100 flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-900">Notifications</span>
                              {unreadNotifs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => void handleMarkAllNotifications()}
                                  className="text-xs text-[#0284c7] hover:underline font-normal"
                                >
                                  Mark all read
                                </button>
                              )}
                            </div>
                            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                              {notifications.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-400">
                                  No notifications
                                </div>
                              ) : (
                                notifications.map((n) => (
                                  <div
                                    key={n.id}
                                    onClick={() => void handleNotificationClick(n)}
                                    className={cn(
                                      'p-3 text-xs hover:bg-slate-50 transition-colors cursor-pointer',
                                      !n.is_read && 'bg-sky-50/50'
                                    )}
                                  >
                                    <p className="font-semibold text-slate-800">{n.title}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">{n.body}</p>
                                    <span className="text-xs text-slate-400 mt-1 block">
                                      {formatRelativeTime(n.created_at)}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Settings button matching mockup */}
                    <Link
                      href="/admin/settings"
                      className="w-9 h-9 rounded-full border border-slate-200/80 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                      title="System Settings"
                    >
                      <Settings className="w-4 h-4" />
                    </Link>

                    {/* User Profile popover */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileMenuOpen((prev) => !prev);
                          setNotifOpen(false);
                        }}
                        className="hidden sm:flex items-center gap-2 h-9 px-3 rounded-full border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer shadow-xs"
                        title="View My Profile"
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="truncate max-w-[140px]">
                          {currentUser?.full_name || 'My Profile'}
                        </span>
                        <ChevronDown className={cn('w-3.5 h-3.5 text-slate-400 transition-transform duration-200', profileMenuOpen && 'rotate-180')} />
                      </button>

                      {profileMenuOpen && (
                        <>
                          <div className="fixed inset-0 z-30" onClick={() => setProfileMenuOpen(false)} />
                          <div className="absolute right-0 mt-1.5 w-80 bg-white rounded-2xl border border-slate-200 shadow-xl z-40 p-4 origin-top-right animate-pop">
                            {/* User Profile Card Header */}
                            <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                              <div className="w-11 h-11 rounded-full bg-linear-to-tr from-[#0b224d] to-[#1a3a70] text-white font-semibold text-sm flex items-center justify-center shadow-xs shrink-0">
                                {getInitials(currentUser?.full_name || 'U')}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {currentUser?.full_name}
                                  </p>
                                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Active
                                  </span>
                                </div>
                                <p className="text-xs text-slate-500 truncate mt-0.5">
                                  {currentUser?.email}
                                </p>
                              </div>
                            </div>

                            {/* Profile Attributes */}
                            <div className="py-3 space-y-2 text-xs border-b border-slate-100">
                              <div className="flex items-center justify-between text-slate-600">
                                <span className="text-slate-400">Staff ID</span>
                                <span className="font-mono font-semibold text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded text-xs">
                                  {currentUser?.staff_id || 'N/A'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span className="text-slate-400">Role</span>
                                {currentUser?.role ? (
                                  <RoleBadge role={currentUser.role} />
                                ) : (
                                  <span className="text-slate-500">Staff</span>
                                )}
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span className="text-slate-400">Designation</span>
                                <span className="font-normal text-slate-800 text-right truncate max-w-[160px]">
                                  {currentUser?.job_title || 'IT Specialist'}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-slate-600">
                                <span className="text-slate-400">Department</span>
                                <span className="font-normal text-slate-800 text-right truncate max-w-[160px]">
                                  {currentUser?.department_name || currentPersonnel?.department_unit || 'Information Technology'}
                                </span>
                              </div>
                            </div>

                            {/* Self-service Links */}
                            <div className="pt-3 space-y-1">
                              <Link
                                href="/it/assigned"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-normal text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                              >
                                <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                                <span>My In-Progress Logs</span>
                                {myAssignedCount > 0 && (
                                  <span className="ml-auto bg-sky-100 text-sky-800 font-semibold px-1.5 py-0.2 rounded text-xs">
                                    {myAssignedCount}
                                  </span>
                                )}
                              </Link>

                              <Link
                                href="/forgot-password"
                                onClick={() => setProfileMenuOpen(false)}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-normal text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                              >
                                <Lock className="w-3.5 h-3.5 text-slate-400" />
                                <span>Change Password</span>
                              </Link>

                              <button
                                type="button"
                                onClick={() => void handleSignOut()}
                                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-normal text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                              >
                                <LogOut className="w-3.5 h-3.5 text-red-500" />
                                <span>Sign Out</span>
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </header>

                {/* Page Content Container */}
                <main
                  className={cn(
                    'flex-1 w-full mx-auto bg-[#f8fafc] animate-fade-in-up',
                    fitScreen
                      ? 'min-h-[calc(100vh-3.5rem)] p-3 sm:p-4 flex flex-col'
                      : 'max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8'
                  )}
                >

                  {loading ? (
                    <div className="py-16 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                      <div className="w-5 h-5 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin" />
                      <span>Loading JoeHan IT Service Desk workspace…</span>
                    </div>
                  ) : (
                    children
                  )}
                </main>
              </div>
            </div>
            );
}
