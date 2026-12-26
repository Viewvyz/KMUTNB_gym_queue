import { Dumbbell, Globe, LogOut, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminView } from './components/AdminView';
import { EquipmentView } from './components/EquipmentView';
import { LiveQueueView } from './components/LiveQueueView';
import { LoginView } from './components/LoginView';
import { MyQueueView } from './components/MyQueueView';
import { StaffDeskView } from './components/StaffDeskView';
import { ShiftUnit, TimeDebuggerWidget } from './components/TimeDebuggerWidget';
import { translations } from './locales/translations';
import { ApiError, apiRequest, createRealtimeSocket } from './services/api';
import {
  AdminSessionItem,
  AnalyticsSummary,
  AuditLogItem,
  BookingDto,
  ClockState,
  EquipmentCondition,
  EquipmentItem,
  Locale,
  NotificationItem,
  PhysicalTicket,
  Role,
  SessionSummary,
  SystemPolicy,
  UserDto,
} from './types';

type Tab = 'live' | 'my-queue' | 'equipment' | 'staff' | 'admin' | 'login';

export default function App() {
  const [locale, setLocale] = useState<Locale>('th');
  const [tab, setTab] = useState<Tab>('live');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [user, setUser] = useState<UserDto | null>(null);
  const [demoUsers, setDemoUsers] = useState<UserDto[]>([]);
  const [session, setSession] = useState<SessionSummary | null>(null);
  const [allSessions, setAllSessions] = useState<SessionSummary[]>([]);
  const [clock, setClock] = useState<ClockState | null>(null);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [activeBooking, setActiveBooking] = useState<BookingDto | null>(null);
  const [history, setHistory] = useState<BookingDto[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Staff/Admin state
  const [staffQueue, setStaffQueue] = useState<{
    bookings: BookingDto[];
    tickets: PhysicalTicket[];
    students: UserDto[];
  }>({ bookings: [], tickets: [], students: [] });
  const [policies, setPolicies] = useState<SystemPolicy[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserDto[]>([]);
  const [adminTickets, setAdminTickets] = useState<PhysicalTicket[]>([]);
  const [adminBookings, setAdminBookings] = useState<BookingDto[]>([]);
  const [adminSessions, setAdminSessions] = useState<AdminSessionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);

  const t = translations[locale];

  const notify = useCallback((type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 4000);
  }, []);

  const handleErr = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError) {
        notify('err', err.localized(locale));
      } else {
        notify('err', locale === 'th' ? 'เกิดข้อผิดพลาด' : 'Unexpected error');
      }
    },
    [locale, notify]
  );

  const loadPublic = useCallback(async () => {
    const [sess, list, eq] = await Promise.all([
      apiRequest<SessionSummary | null>('/sessions/current'),
      apiRequest<SessionSummary[]>('/sessions'),
      apiRequest<EquipmentItem[]>('/equipment'),
    ]);
    setSession(sess);
    setAllSessions(list);
    setEquipment(eq);
    apiRequest<ClockState>('/debug/clock').then(setClock).catch(() => setClock(null));
    return sess;
  }, []);

  const loadUserData = useCallback(async (u: UserDto | null, currentSessionId?: string) => {
    if (!u) {
      setActiveBooking(null);
      setHistory([]);
      setNotifications([]);
      return;
    }
    const [freshMe, act, hist, notifs] = await Promise.all([
      apiRequest<UserDto>('/auth/me').catch(() => u),
      apiRequest<BookingDto | null>('/bookings/me'),
      apiRequest<BookingDto[]>('/bookings/me/history'),
      apiRequest<NotificationItem[]>('/notifications'),
    ]);
    setUser((prev) => {
      if (
        prev &&
        prev.id === freshMe.id &&
        prev.accountState === freshMe.accountState &&
        prev.noShowLevel === freshMe.noShowLevel &&
        prev.suspendedUntil === freshMe.suspendedUntil &&
        prev.isBlacklisted === freshMe.isBlacklisted &&
        prev.preferredLocale === freshMe.preferredLocale
      ) {
        return prev;
      }
      return freshMe;
    });
    setActiveBooking(act);
    setHistory(hist);
    setNotifications(notifs);

    if ((u.role === 'STAFF' || u.role === 'ADMIN') && currentSessionId) {
      const q = await apiRequest<{
        bookings: BookingDto[];
        tickets: PhysicalTicket[];
        students: UserDto[];
      }>(`/staff/sessions/${currentSessionId}/queue`);
      setStaffQueue(q);
    }

    if (u.role === 'ADMIN') {
      const [pol, users, tickets, bookings, sessions, logs, summary] = await Promise.all([
        apiRequest<SystemPolicy[]>('/admin/policies'),
        apiRequest<UserDto[]>('/admin/users'),
        apiRequest<PhysicalTicket[]>('/admin/tickets'),
        apiRequest<BookingDto[]>('/admin/bookings'),
        apiRequest<AdminSessionItem[]>('/admin/sessions'),
        apiRequest<AuditLogItem[]>('/admin/audit-logs'),
        apiRequest<AnalyticsSummary>('/admin/analytics/summary'),
      ]);
      setPolicies(pol);
      setAdminUsers(users);
      setAdminTickets(tickets);
      setAdminBookings(bookings);
      setAdminSessions(sessions);
      setAuditLogs(logs);
      setAnalytics(summary);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    const sess = await loadPublic();
    await loadUserData(user, sess?.id);
  }, [loadPublic, loadUserData, user]);

  // Initial load
  useEffect(() => {
    (async () => {
      try {
        const sess = await loadPublic();
        apiRequest<UserDto[]>('/auth/dev-users').then(setDemoUsers).catch(() => {});
        try {
          const me = await apiRequest<UserDto>('/auth/me');
          setUser(me);
          setLocale(me.preferredLocale === 'en' ? 'en' : 'th');
          await loadUserData(me, sess?.id);
        } catch {
          setUser(null);
        }
        apiRequest('/analytics/visit', {
          method: 'POST',
          body: JSON.stringify({ path: '/' }),
        }).catch(() => {});
      } catch (err) {
        handleErr(err);
      }
    })();
  }, [loadPublic, loadUserData, handleErr]);

  // Real-time Socket.IO subscription
  useEffect(() => {
    const socket = createRealtimeSocket();
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('queue:updated', (summary: SessionSummary) => {
      setSession(summary);
      apiRequest<SessionSummary[]>('/sessions').then(setAllSessions).catch(() => {});
      if (user?.role === 'STAFF' || user?.role === 'ADMIN') {
        loadUserData(user, summary.id).catch(() => {});
      }
    });
    socket.on('clock:updated', (payload: { clock: ClockState; currentSession: SessionSummary | null }) => {
      setClock(payload.clock);
      if (payload.currentSession) setSession(payload.currentSession);
      apiRequest<SessionSummary[]>('/sessions').then(setAllSessions).catch(() => {});
      if (user) loadUserData(user, payload.currentSession?.id ?? session?.id).catch(() => {});
    });
    socket.on('equipment:updated', () => {
      apiRequest<EquipmentItem[]>('/equipment').then(setEquipment).catch(() => {});
    });
    socket.on('booking:updated', () => {
      if (user) loadUserData(user, session?.id).catch(() => {});
    });
    socket.on('notification:new', (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev]);
    });
    return () => {
      socket.disconnect();
    };
  }, [user, session?.id, loadUserData]);

  const withBusy = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      handleErr(err);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLocale = () => {
    const next: Locale = locale === 'th' ? 'en' : 'th';
    setLocale(next);
    if (user) {
      apiRequest('/auth/me/locale', {
        method: 'PATCH',
        body: JSON.stringify({ locale: next }),
      }).catch(() => {});
    }
  };

  const handleDevLogin = (email: string) =>
    withBusy(async () => {
      const res = await apiRequest<{ user: UserDto }>('/auth/dev-login', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setUser(res.user);
      const sess = await loadPublic();
      await loadUserData(res.user, sess?.id);
      setTab(res.user.role === 'STAFF' ? 'staff' : res.user.role === 'ADMIN' ? 'admin' : 'live');
      notify('ok', locale === 'th' ? `เข้าสู่ระบบเป็น ${res.user.fullName}` : `Signed in as ${res.user.fullName}`);
    });

  const handleLogout = () =>
    withBusy(async () => {
      await apiRequest('/auth/logout', { method: 'POST' });
      setUser(null);
      setActiveBooking(null);
      setHistory([]);
      setNotifications([]);
      setTab('live');
    });

  const handleBookOnline = () =>
    withBusy(async () => {
      await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({ sessionId: session?.id }),
      });
      await refreshAll();
      setTab('my-queue');
      notify('ok', locale === 'th' ? 'ดำเนินการจองสำเร็จ!' : 'Booking submitted!');
    });

  const handleShiftClock = (unit: ShiftUnit, amount: number) =>
    withBusy(async () => {
      const next = await apiRequest<ClockState>('/debug/clock/shift', {
        method: 'POST',
        body: JSON.stringify({ unit, amount }),
      });
      setClock(next);
      await refreshAll();
      const tr = next.triggered;
      if (tr && (tr.autoNoShows > 0 || tr.expiredOffers > 0 || tr.sessionsUpdated > 0)) {
        const msg =
          locale === 'th'
            ? `เลื่อนเวลาแล้ว (อัปเดต ${tr.sessionsUpdated} รอบ, ${tr.autoNoShows} No-show, ${tr.expiredOffers} Offer หมดอายุ)`
            : `Clock shifted (${tr.sessionsUpdated} rounds, ${tr.autoNoShows} no-shows, ${tr.expiredOffers} expired offers)`;
        notify('ok', msg);
      }
    });

  const handleResetClock = () =>
    withBusy(async () => {
      const next = await apiRequest<ClockState>('/debug/clock/reset', { method: 'POST' });
      setClock(next);
      await refreshAll();
      notify('ok', locale === 'th' ? 'รีเซ็ตนาฬิกาเป็นเวลาจริงแล้ว' : 'Clock reset to real time');
    });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <button onClick={() => setTab('live')} className="flex items-center gap-2.5 text-left">
            <div className="rounded-xl bg-brand-500 p-2 text-white">
              <Dumbbell className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold leading-none text-slate-900">{t.appName}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{t.appSubtitle}</div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {connected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {connected ? t.liveConnected : t.liveDisconnected}
            </span>

            <button
              onClick={handleToggleLocale}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
            >
              <Globe className="h-3.5 w-3.5" />
              {locale.toUpperCase()}
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden md:inline text-xs font-medium text-slate-700 max-w-[160px] truncate">
                  {user.fullName}
                </span>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.logout}</span>
                </button>
              </div>
            ) : (
              <button
                onClick={() => setTab('login')}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                {t.login}
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {[
            { id: 'live', label: t.navLive, show: true },
            { id: 'my-queue', label: `${t.navMyQueue}${unreadCount > 0 ? ` (${unreadCount})` : ''}`, show: true },
            { id: 'equipment', label: t.navEquipment, show: true },
            { id: 'staff', label: t.navStaff, show: user?.role === 'STAFF' || user?.role === 'ADMIN' },
            { id: 'admin', label: t.navAdmin, show: user?.role === 'ADMIN' },
          ]
            .filter((item) => item.show)
            .map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-brand-500 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
        </nav>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 px-4">
          <div
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${
              toast.type === 'ok' ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            {toast.msg}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className={`mx-auto max-w-5xl px-4 py-6 ${clock ? 'xl:mr-[284px]' : ''}`}>
        {tab === 'live' && (
          <LiveQueueView
            locale={locale}
            session={session}
            allSessions={allSessions}
            equipment={equipment}
            user={user}
            busy={busy}
            onBook={handleBookOnline}
            onGoLogin={() => setTab('login')}
            onGoEquipment={() => setTab('equipment')}
          />
        )}

        {tab === 'my-queue' && (
          <MyQueueView
            locale={locale}
            user={user}
            activeBooking={activeBooking}
            history={history}
            notifications={notifications}
            busy={busy}
            onGoLogin={() => setTab('login')}
            onCancel={(id) =>
              withBusy(async () => {
                await apiRequest(`/bookings/${id}/cancel`, { method: 'POST' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ยกเลิกการจองเรียบร้อย' : 'Booking cancelled');
              })
            }
            onAcceptOffer={(id) =>
              withBusy(async () => {
                await apiRequest(`/bookings/${id}/accept-offer`, { method: 'POST' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ยืนยันรับสิทธิ์สำเร็จ!' : 'Offer accepted!');
              })
            }
            onMarkAllRead={() =>
              withBusy(async () => {
                await apiRequest('/notifications/read-all', { method: 'PATCH' });
                setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
              })
            }
          />
        )}

        {tab === 'equipment' && (
          <EquipmentView
            locale={locale}
            items={equipment}
            user={user}
            busy={busy}
            onReport={(id, description) =>
              withBusy(async () => {
                await apiRequest(`/equipment/${id}/report`, {
                  method: 'POST',
                  body: JSON.stringify({ description }),
                });
                await loadPublic();
                notify('ok', locale === 'th' ? 'ส่งแจ้งชำรุดแล้ว' : 'Issue reported');
              })
            }
            onUpdateStatus={(id, conditionStatus: EquipmentCondition) =>
              withBusy(async () => {
                await apiRequest(`/equipment/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ conditionStatus }),
                });
                await loadPublic();
                notify('ok', locale === 'th' ? 'อัปเดตสถานะอุปกรณ์แล้ว' : 'Equipment updated');
              })
            }
          />
        )}

        {tab === 'staff' && (
          <StaffDeskView
            locale={locale}
            bookings={staffQueue.bookings}
            tickets={staffQueue.tickets}
            students={staffQueue.students}
            busy={busy}
            onWalkIn={(userId) =>
              withBusy(async () => {
                await apiRequest('/staff/bookings/walk-in', {
                  method: 'POST',
                  body: JSON.stringify({ userId, sessionId: session?.id }),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'เพิ่มคิว Walk-in สำเร็จ' : 'Walk-in added');
              })
            }
            onCheckIn={(bookingId, ticketId) =>
              withBusy(async () => {
                await apiRequest(`/staff/bookings/${bookingId}/check-in`, {
                  method: 'POST',
                  body: JSON.stringify({ ticketId }),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'จ่ายบัตรจริงสำเร็จ' : 'Ticket issued');
              })
            }
            onReturn={(bookingId) =>
              withBusy(async () => {
                await apiRequest(`/staff/bookings/${bookingId}/return-ticket`, { method: 'POST' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'รับคืนบัตรจริงเรียบร้อย' : 'Ticket returned');
              })
            }
            onNoShow={(bookingId) =>
              withBusy(async () => {
                await apiRequest(`/staff/bookings/${bookingId}/no-show`, { method: 'POST' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'บันทึก No-show แล้ว' : 'Marked as no-show');
              })
            }
            onCancel={(bookingId) =>
              withBusy(async () => {
                await apiRequest(`/staff/bookings/${bookingId}/cancel`, {
                  method: 'POST',
                  body: JSON.stringify({ reason: 'Cancelled by staff' }),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ยกเลิกคิวเรียบร้อย' : 'Booking cancelled');
              })
            }
          />
        )}

        {tab === 'admin' && (
          <AdminView
            locale={locale}
            policies={policies}
            users={adminUsers}
            tickets={adminTickets}
            bookings={adminBookings}
            sessions={adminSessions}
            equipment={equipment}
            auditLogs={auditLogs}
            analytics={analytics}
            busy={busy}
            onUpdatePolicy={(key, value) =>
              withBusy(async () => {
                await apiRequest(`/admin/policies/${key}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ value }),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'บันทึกค่าตั้งระบบแล้ว' : 'Policy updated');
              })
            }
            onBlacklistAdd={(userId, reason) =>
              withBusy(async () => {
                await apiRequest(`/admin/users/${userId}/blacklist`, {
                  method: 'POST',
                  body: JSON.stringify({ reason }),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ขึ้นบัญชีดำเรียบร้อย' : 'User blacklisted');
              })
            }
            onBlacklistRemove={(userId) =>
              withBusy(async () => {
                await apiRequest(`/admin/users/${userId}/blacklist`, { method: 'DELETE' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ปลดบัญชีดำเรียบร้อย' : 'User removed from blacklist');
              })
            }
            onResetPenalty={(userId) =>
              withBusy(async () => {
                await apiRequest(`/admin/users/${userId}/reset-penalty`, { method: 'POST' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'รีเซ็ตประวัติโทษเรียบร้อย (0/3)' : 'Penalty reset (0/3)');
              })
            }
            onUpdateUser={(userId, payload) =>
              withBusy(async () => {
                await apiRequest(`/admin/users/${userId}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'อัปเดตข้อมูลผู้ใช้แล้ว' : 'User updated');
              })
            }
            onUpdateTicket={(ticketId, status, forceRelease) =>
              withBusy(async () => {
                await apiRequest(`/admin/tickets/${ticketId}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ status, forceRelease }),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'อัปเดตสถานะบัตรแล้ว' : 'Ticket updated');
              })
            }
            onDeleteBooking={(bookingId) =>
              withBusy(async () => {
                await apiRequest(`/admin/bookings/${bookingId}`, { method: 'DELETE' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ลบรายการจองเรียบร้อย' : 'Booking deleted');
              })
            }
            onCreateSession={(payload) =>
              withBusy(async () => {
                await apiRequest('/admin/sessions', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'สร้างรอบเวลาใหม่แล้ว' : 'Session created');
              })
            }
            onUpdateSession={(sessionId, payload) =>
              withBusy(async () => {
                await apiRequest(`/admin/sessions/${sessionId}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'อัปเดตรอบเวลาแล้ว' : 'Session updated');
              })
            }
            onDeleteSession={(sessionId) =>
              withBusy(async () => {
                await apiRequest(`/admin/sessions/${sessionId}`, { method: 'DELETE' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ลบรอบเวลาแล้ว' : 'Session deleted');
              })
            }
            onCreateEquipment={(payload) =>
              withBusy(async () => {
                await apiRequest('/admin/equipment', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                await refreshAll();
                notify('ok', locale === 'th' ? 'เพิ่มอุปกรณ์แล้ว' : 'Equipment added');
              })
            }
            onDeleteEquipment={(id) =>
              withBusy(async () => {
                await apiRequest(`/admin/equipment/${id}`, { method: 'DELETE' });
                await refreshAll();
                notify('ok', locale === 'th' ? 'ลบอุปกรณ์แล้ว' : 'Equipment deleted');
              })
            }
          />
        )}

        {tab === 'login' && (
          <LoginView locale={locale} demoUsers={demoUsers} busy={busy} onLogin={handleDevLogin} />
        )}
      </main>

      {/* Floating Frozen Time Debugger Side Panel (dev mode only) */}
      <TimeDebuggerWidget
        locale={locale}
        clock={clock}
        busy={busy}
        onShift={handleShiftClock}
        onReset={handleResetClock}
      />
    </div>
  );
}

