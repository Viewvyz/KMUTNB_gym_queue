-- CreateEnum
CREATE TYPE "Role" AS ENUM ('STUDENT', 'PERSONNEL', 'STAFF', 'ADMIN');
CREATE TYPE "SessionStatus" AS ENUM ('UPCOMING', 'OPEN', 'ACTIVE', 'CLOSED');
CREATE TYPE "TicketStatus" AS ENUM ('AVAILABLE', 'ISSUED', 'DISABLED');
CREATE TYPE "BookingSource" AS ENUM ('ONLINE', 'WALK_IN');
CREATE TYPE "BookingStatus" AS ENUM ('WAITLISTED', 'OFFERED', 'RESERVED', 'CHECKED_IN', 'RETURNED', 'CANCELLED', 'NO_SHOW', 'EXPIRED');
CREATE TYPE "TicketEventType" AS ENUM ('CREATED', 'OFFERED', 'CHECKED_IN', 'EARLY_RETURN', 'RETURNED', 'CANCELLED', 'NO_SHOW', 'EXPIRED', 'REORDERED');
CREATE TYPE "BlacklistAction" AS ENUM ('ADD', 'REMOVE');
CREATE TYPE "EquipmentCondition" AS ENUM ('NORMAL', 'DAMAGED', 'OUT_OF_SERVICE');
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "student_code" TEXT,
    "full_name" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'STUDENT',
    "no_show_level" INTEGER NOT NULL DEFAULT 0,
    "suspended_until" TIMESTAMP(3),
    "is_blacklisted" BOOLEAN NOT NULL DEFAULT false,
    "preferred_locale" TEXT NOT NULL DEFAULT 'th',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "gym_sessions" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "session_date" DATE NOT NULL,
    "start_at" TIMESTAMP(3) NOT NULL,
    "end_at" TIMESTAMP(3) NOT NULL,
    "ticket_capacity" INTEGER NOT NULL DEFAULT 30,
    "status" "SessionStatus" NOT NULL DEFAULT 'UPCOMING',
    "is_prime_time" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gym_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "physical_tickets" (
    "id" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'AVAILABLE',
    "current_booking_id" TEXT,

    CONSTRAINT "physical_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "ticket_id" INTEGER,
    "source" "BookingSource" NOT NULL DEFAULT 'ONLINE',
    "status" "BookingStatus" NOT NULL,
    "queue_number" INTEGER NOT NULL,
    "waitlist_joined_at" TIMESTAMP(3),
    "offer_expires_at" TIMESTAMP(3),
    "checked_in_at" TIMESTAMP(3),
    "returned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ticket_events" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "event_type" "TicketEventType" NOT NULL,
    "actor_id" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "penalty_records" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "offence_level" INTEGER NOT NULL,
    "suspend_start" TIMESTAMP(3) NOT NULL,
    "suspend_end" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "overridden_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "penalty_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "blacklist_records" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "action" "BlacklistAction" NOT NULL,
    "reason" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blacklist_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "system_policies" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "updated_by" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_policies_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "equipment_items" (
    "id" TEXT NOT NULL,
    "name_th" TEXT NOT NULL,
    "name_en" TEXT NOT NULL,
    "condition_status" "EquipmentCondition" NOT NULL DEFAULT 'NORMAL',
    "note" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "equipment_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "equipment_reports" (
    "id" TEXT NOT NULL,
    "equipment_id" TEXT NOT NULL,
    "reported_by" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "equipment_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title_key" TEXT NOT NULL,
    "payload" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before_state" JSONB,
    "after_state" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "page_visits" (
    "id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "anon_visitor_hash" TEXT NOT NULL,
    "user_agent_type" TEXT NOT NULL,
    "visited_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_visits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_student_code_key" ON "users"("student_code");
CREATE INDEX "gym_sessions_session_date_start_at_idx" ON "gym_sessions"("session_date", "start_at");
CREATE UNIQUE INDEX "physical_tickets_code_key" ON "physical_tickets"("code");
CREATE UNIQUE INDEX "physical_tickets_current_booking_id_key" ON "physical_tickets"("current_booking_id");
CREATE INDEX "bookings_session_id_status_queue_number_idx" ON "bookings"("session_id", "status", "queue_number");
CREATE INDEX "bookings_user_id_status_idx" ON "bookings"("user_id", "status");
CREATE INDEX "ticket_events_booking_id_created_at_idx" ON "ticket_events"("booking_id", "created_at");
CREATE UNIQUE INDEX "penalty_records_booking_id_key" ON "penalty_records"("booking_id");
CREATE INDEX "penalty_records_user_id_created_at_idx" ON "penalty_records"("user_id", "created_at");
CREATE INDEX "blacklist_records_user_id_created_at_idx" ON "blacklist_records"("user_id", "created_at");
CREATE INDEX "equipment_reports_equipment_id_created_at_idx" ON "equipment_reports"("equipment_id", "created_at");
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
CREATE INDEX "page_visits_visited_at_path_idx" ON "page_visits"("visited_at", "path");

-- BR-03, BR-04, BR-05: Enforce at most ONE active/unreturned booking per user at the DB level
CREATE UNIQUE INDEX "uniq_one_active_booking_per_user"
ON "bookings" ("user_id")
WHERE "status" IN ('WAITLISTED', 'OFFERED', 'RESERVED', 'CHECKED_IN');

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "gym_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "physical_tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "penalty_records" ADD CONSTRAINT "penalty_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "penalty_records" ADD CONSTRAINT "penalty_records_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "penalty_records" ADD CONSTRAINT "penalty_records_overridden_by_fkey" FOREIGN KEY ("overridden_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "blacklist_records" ADD CONSTRAINT "blacklist_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "blacklist_records" ADD CONSTRAINT "blacklist_records_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "system_policies" ADD CONSTRAINT "system_policies_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "equipment_reports" ADD CONSTRAINT "equipment_reports_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipment_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "equipment_reports" ADD CONSTRAINT "equipment_reports_reported_by_fkey" FOREIGN KEY ("reported_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

