export type Locale = 'th' | 'en';
export type Role = 'STUDENT' | 'PERSONNEL' | 'STAFF' | 'ADMIN';
export type AccountState = 'normal' | 'online_suspended' | 'blacklisted';
export type BookingStatus =
  | 'WAITLISTED'
  | 'OFFERED'
  | 'RESERVED'
  | 'CHECKED_IN'
  | 'RETURNED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'EXPIRED';
export type EquipmentCondition = 'NORMAL' | 'DAMAGED' | 'OUT_OF_SERVICE';

export interface UserDto {
  id: string;
  email: string;
  studentCode: string | null;
  fullName: string;
  role: Role;
  accountState: AccountState;
  noShowLevel: number;
  suspendedUntil: string | null;
  isBlacklisted: boolean;
  preferredLocale: Locale;
}

export interface SessionSummary {
  id: string;
  name: string;
  sessionDate: string;
  startAt: string;
  endAt: string;
  status: 'UPCOMING' | 'OPEN' | 'ACTIVE' | 'CLOSED';
  isPrimeTime: boolean;
  ticketCapacity: number;
  availableTickets: number;
  reservedCount: number;
  offeredCount: number;
  checkedInCount: number;
  waitingCount: number;
  estimatedWaitMinutes: number;
  cancelDeadline?: string;
  graceDeadline?: string;
  isCancelAllowed?: boolean;
  isGraceExpired?: boolean;
  policies: {
    cancelCutoffMinutes: number;
    gracePeriodMinutes: number;
    offerTimeoutMinutes: number;
  };
}

export interface ClockState {
  now: string;
  realNow: string;
  frozen: boolean;
  offsetMs: number;
  currentSession?: SessionSummary | null;
  triggered?: {
    sessionsUpdated: number;
    expiredOffers: number;
    autoNoShows: number;
  };
}

export interface PhysicalTicket {
  id: number;
  code: string;
  status: 'AVAILABLE' | 'ISSUED' | 'DISABLED';
  currentBookingId: string | null;
}

export interface BookingDto {
  id: string;
  userId: string;
  sessionId: string;
  ticketId: number | null;
  source: 'ONLINE' | 'WALK_IN';
  status: BookingStatus;
  queueNumber: number;
  waitlistJoinedAt: string | null;
  offerExpiresAt: string | null;
  checkedInAt: string | null;
  returnedAt: string | null;
  createdAt: string;
  waitlistPosition?: number | null;
  session: {
    id: string;
    name: string;
    startAt: string;
    endAt: string;
  };
  ticket: PhysicalTicket | null;
  user?: UserDto;
}

export interface EquipmentItem {
  id: string;
  nameTh: string;
  nameEn: string;
  conditionStatus: EquipmentCondition;
  note: string | null;
  updatedAt: string;
  reports: Array<{ id: string; description: string; status: string; createdAt: string }>;
}

export interface NotificationItem {
  id: string;
  type: string;
  titleKey: string;
  payload: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

export interface SystemPolicy {
  key: string;
  value: string;
  description: string;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  beforeState: unknown;
  afterState: unknown;
  createdAt: string;
  actor: { fullName: string; email: string; role: Role } | null;
}

export interface AnalyticsSummary {
  totalVisitsToday: number;
  uniqueVisitorsToday: number;
  totalBookingsToday: number;
}

export interface AdminSessionItem {
  id: string;
  name: string;
  sessionDate: string;
  startAt: string;
  endAt: string;
  ticketCapacity: number;
  status: 'UPCOMING' | 'OPEN' | 'ACTIVE' | 'CLOSED';
  isPrimeTime: boolean;
  _count: { bookings: number };
}

