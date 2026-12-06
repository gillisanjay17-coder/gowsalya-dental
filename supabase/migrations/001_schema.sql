-- =============================================================================
-- Gowsalya Dental Care — Supabase schema (spec §14)
--
--  * UUID primary keys, created_at / updated_at / created_by on every table
--  * Soft delete only (deleted_at) — hard DELETE is revoked from app roles
--  * Row Level Security by role: 'doctor' (admin) and 'receptionist'
--  * Gap-free, never-reused per-year counters for OP / invoice / estimate /
--    receipt numbers (row-locked with FOR UPDATE inside one transaction)
--  * OP Number is immutable once issued (trigger-enforced)
--  * Audit log of every create / update / soft-delete on clinical records
--
-- Run with:  supabase db push    (or paste into the SQL editor)
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Profiles & role helpers
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('doctor', 'receptionist');

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null,
  role        public.app_role not null default 'receptionist',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  deleted_at  timestamptz
);

create or replace function public.current_role_name() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and deleted_at is null
$$;

create or replace function public.is_doctor() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.current_role_name() = 'doctor', false)
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.current_role_name() is not null
$$;

-- -----------------------------------------------------------------------------
-- Common trigger functions
-- -----------------------------------------------------------------------------
create or replace function public.tg_stamp() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.created_at := old.created_at;      -- immutable
    new.created_by := old.created_by;      -- immutable
  end if;
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Clinic settings (single row) & number counters
-- -----------------------------------------------------------------------------
create table public.clinic_settings (
  id                 uuid primary key default gen_random_uuid(),
  clinic_name        text not null default 'Gowsalya Dental Care',
  tagline            text,
  address            text,
  phone              text,
  email              text,
  gstin              text,
  upi_id             text,
  doctor_name        text,
  doctor_qualification text,
  doctor_reg_no      text,
  doctor_signature   text,                  -- storage path or data URL
  op_prefix          text not null default 'GDC',
  inv_prefix         text not null default 'INV',
  est_prefix         text not null default 'EST',
  rcpt_prefix        text not null default 'RCPT',
  hours_start        time not null default '09:30',
  hours_end          time not null default '20:00',
  lunch_start        time not null default '13:30',
  lunch_end          time not null default '14:30',
  sunday_off         boolean not null default true,
  holidays           jsonb not null default '[]',   -- [{date, name}]
  tax_pct            numeric(5,2) not null default 0,
  modules            jsonb not null default '{}',   -- recommended-module toggles
  integrations       jsonb not null default '{}',
  session_timeout_min int not null default 15,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.number_counters (
  kind  text not null check (kind in ('op', 'inv', 'est', 'rcpt')),
  year  int  not null,
  last  int  not null default 0 check (last >= 0),
  primary key (kind, year)
);

-- Returns e.g. GDC-2026-00001. Row lock => concurrent callers serialise; the
-- counter only ever increases, so a number is never reused (even if the row
-- that consumed it is later soft-deleted or its transaction is cancelled
-- after commit).
create or replace function public.next_number(p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare
  y int := extract(year from (now() at time zone 'Asia/Kolkata'))::int;
  n int;
  prefix text;
begin
  insert into number_counters (kind, year, last) values (p_kind, y, 0)
  on conflict (kind, year) do nothing;

  select last + 1 into n from number_counters
   where kind = p_kind and year = y
   for update;

  update number_counters set last = n where kind = p_kind and year = y;

  select case p_kind when 'op'  then op_prefix
                     when 'inv' then inv_prefix
                     when 'est' then est_prefix
                     else rcpt_prefix end
    into prefix
    from clinic_settings where deleted_at is null limit 1;

  return coalesce(prefix, upper(p_kind)) || '-' || y || '-' || lpad(n::text, 5, '0');
end $$;
revoke all on function public.next_number(text) from public;

-- -----------------------------------------------------------------------------
-- Patients & visits
-- -----------------------------------------------------------------------------
create type public.gender as enum ('Male', 'Female', 'Other');
create type public.marital_status as enum ('Single', 'Married', 'Divorced', 'Widowed');

create table public.patients (
  id               uuid primary key default gen_random_uuid(),
  op_number        text not null unique,
  name             text not null check (length(trim(name)) > 1),
  dob              date,
  age              int not null check (age between 0 and 120),
  gender           public.gender not null,
  occupation       text not null,
  marital_status   public.marital_status not null,
  phone            text not null check (phone ~ '^\+91 ?[6-9][0-9]{9}$'),
  address_door     text not null,
  address_area     text not null,
  address_city     text not null,
  address_district text not null,
  address_state    text not null default 'Tamil Nadu',
  address_pin      text not null check (address_pin ~ '^[1-9][0-9]{5}$'),
  emergency_name   text,
  emergency_phone  text,
  guardian_name    text,
  referred_by      text,
  consent_to_store boolean not null default false check (consent_to_store),
  registered_at    timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);
create index patients_phone_idx on public.patients (phone);
create index patients_name_idx  on public.patients (lower(name));

-- OP number: always generated server-side, never editable.
create or replace function public.tg_patient_op() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.op_number := public.next_number('op');
  elsif new.op_number is distinct from old.op_number then
    raise exception 'OP Number % cannot be changed', old.op_number;
  end if;
  return new;
end $$;
create trigger patients_op before insert or update on public.patients
  for each row execute function public.tg_patient_op();

create table public.visits (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  visit_no   int not null,
  date       date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz,
  unique (patient_id, visit_no)
);

-- -----------------------------------------------------------------------------
-- Case sheet (clinical) — one row per visit in each section table
-- -----------------------------------------------------------------------------
create type public.condition_key as enum
  ('diabetes', 'bp', 'thyroid', 'cardiovascular', 'gastrointestinal', 'respiratory', 'others');

create table public.medical_history (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id),
  visit_id    uuid not null references public.visits (id),
  condition   public.condition_key not null,
  present     boolean not null default false,
  note        text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz,
  unique (visit_id, condition),
  -- Doctor's rule: "Others" requires a note.
  constraint others_needs_note check (
    condition <> 'others' or not present or length(trim(coalesce(note, ''))) > 0)
);

-- Allergies / current medications / pregnancy (recommended modules).
-- Kept in their own doctor-only table so the receptionist never sees them.
create table public.medical_history_extra (
  id                  uuid primary key default gen_random_uuid(),
  patient_id          uuid not null references public.patients (id),
  visit_id            uuid not null unique references public.visits (id),
  allergies           text,
  current_medications text,
  pregnancy           text check (pregnancy in ('', 'No', 'Pregnant', 'Lactating')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.dental_history (
  id                uuid primary key default gen_random_uuid(),
  patient_id        uuid not null references public.patients (id),
  visit_id          uuid not null unique references public.visits (id),
  chief_complaint   text not null,
  hpi_onset         text,
  hpi_duration      text,
  hpi_pain_type     text[] not null default '{}',
  hpi_triggers      text[] not null default '{}',
  hpi_relieving     text,
  hpi_swelling      boolean not null default false,
  hpi_notes         text,
  past_procedures   text[] not null default '{}',
  past_last_visit   text,
  past_habits       text[] not null default '{}',
  past_brushing     text,
  past_notes        text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.clinical_exams (
  id                    uuid primary key default gen_random_uuid(),
  patient_id            uuid not null references public.patients (id),
  visit_id              uuid not null unique references public.visits (id),
  dentition             text not null default 'permanent' check (dentition in ('permanent', 'primary', 'mixed')),
  teeth_count_override  int,
  -- Intra-oral examination
  soft_tissue  text, gingiva text[] not null default '{}', tongue text, palate text,
  oral_hygiene text check (oral_hygiene in ('', 'Good', 'Fair', 'Poor')),
  calculus text, stains text, halitosis boolean not null default false, intra_notes text,
  -- Ortho
  malocclusion text check (malocclusion in ('', 'Class I', 'Class II', 'Class III')),
  crowding boolean not null default false, spacing boolean not null default false,
  overjet text, overbite text, crossbite boolean not null default false, midline text, ortho_notes text,
  -- Extra-oral & perio (recommended modules)
  face_symmetry text, tmj text[] not null default '{}', lymph_nodes text, lips text,
  pocket_depth text, bop boolean not null default false, perio_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create type public.finding_type as enum
  ('missing', 'filled', 'fractured', 'discolored', 'wasting', 'mobility', 'caries', 'ortho');

create table public.tooth_findings (
  id          uuid primary key default gen_random_uuid(),
  exam_id     uuid not null references public.clinical_exams (id),
  patient_id  uuid not null references public.patients (id),
  tooth       int not null check (tooth between 11 and 85),      -- FDI
  finding     public.finding_type not null,
  detail      text,                    -- material / fracture type / grade …
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);
create index tooth_findings_exam_idx on public.tooth_findings (exam_id);

create table public.vitals (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id),
  visit_id    uuid not null unique references public.visits (id),
  bp_sys int, bp_dia int, pulse int, rbs numeric(6,1), hba1c numeric(4,1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.investigations (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id),
  visit_id    uuid not null references public.visits (id),
  name        text not null,                     -- IOPA / OPG / CBCT / blood …
  result      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.diagnoses (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id),
  visit_id    uuid not null references public.visits (id),
  kind        text not null default 'provisional' check (kind in ('provisional', 'final')),
  text        text not null,
  teeth       int[] not null default '{}',
  date        date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Masters
-- -----------------------------------------------------------------------------
create table public.procedures_master (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  category    text not null,
  price       numeric(12,2) not null check (price >= 0),
  sessions    int not null default 1,
  multi_visit boolean not null default false,
  consent_template_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.medicines_master (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  generic        text not null,
  category       text not null,
  strength       text not null,
  form           text not null check (form in ('Tablet', 'Capsule', 'Mouthwash', 'Gel', 'Syrup')),
  default_dosage text not null default '1-0-1',
  default_timing text not null default 'After Food',
  default_days   int not null default 3,
  price          numeric(10,2) not null default 0,
  stock          int,
  allergy_tags   text[] not null default '{}',   -- e.g. {penicillin}, {nsaid}
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz,
  unique (name, strength)
);

create table public.rx_templates (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  items      jsonb not null default '[]',   -- [{medicine_id, dosage, timing, days, instructions}]
  advice     text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.consent_templates (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  body       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);
alter table public.procedures_master
  add constraint procedures_consent_fk foreign key (consent_template_id) references public.consent_templates (id);

-- -----------------------------------------------------------------------------
-- Treatment plan
-- -----------------------------------------------------------------------------
create table public.treatment_plans (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  label      text not null default 'Plan A',
  selected   boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.treatment_items (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references public.treatment_plans (id),
  patient_id   uuid not null references public.patients (id),
  tooth        int check (tooth between 11 and 85),
  procedure_id uuid not null references public.procedures_master (id),
  phase        text not null default 'Phase 1' check (phase in ('Urgent', 'Phase 1', 'Phase 2', 'Optional')),
  sessions     int not null default 1,
  status       text not null default 'Planned' check (status in ('Planned', 'In Progress', 'Completed')),
  notes        text,
  sort_order   int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.treatment_sessions (
  id         uuid primary key default gen_random_uuid(),
  item_id    uuid not null references public.treatment_items (id),
  patient_id uuid not null references public.patients (id),
  date       date not null,
  done       text not null,
  la         text,
  materials  text,
  notes      text,
  next_step  text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Cost estimation
-- -----------------------------------------------------------------------------
create table public.estimates (
  id                 uuid primary key default gen_random_uuid(),
  number             text not null unique,
  patient_id         uuid not null references public.patients (id),
  plan_id            uuid references public.treatment_plans (id),
  date               date not null default (now() at time zone 'Asia/Kolkata')::date,
  valid_until        date not null,
  status             text not null default 'Draft' check (status in ('Draft', 'Shared', 'Accepted', 'Declined')),
  overall_disc_type  text not null default 'amount' check (overall_disc_type in ('amount', 'percent')),
  overall_disc_value numeric(12,2) not null default 0,
  tax_pct            numeric(5,2) not null default 0,
  instalments        jsonb not null default '[]',
  invoice_id         uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.estimate_items (
  id          uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.estimates (id),
  procedure   text not null,
  tooth       int,
  qty         int not null default 1 check (qty > 0),
  unit_price  numeric(12,2) not null check (unit_price >= 0),
  disc_type   text not null default 'amount' check (disc_type in ('amount', 'percent')),
  disc_value  numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Medicine (Tablet) prescriptions
-- -----------------------------------------------------------------------------
create table public.prescriptions (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id),
  visit_id    uuid references public.visits (id),
  date        date not null default (now() at time zone 'Asia/Kolkata')::date,
  diagnosis   text,
  advice      text,
  review_date date,
  bilingual   boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.prescription_items (
  id              uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id),
  medicine_id     uuid references public.medicines_master (id),
  name            text not null,
  strength        text,
  form            text,
  dosage          text not null,           -- 1-0-1 / SOS
  timing          text,
  days            int not null default 3,
  qty             int not null default 0,
  instructions    text,
  allergy_override_reason text,            -- recorded when doctor overrides an allergy warning
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Consents, appointments, recalls, lab
-- -----------------------------------------------------------------------------
create table public.consents (
  id          uuid primary key default gen_random_uuid(),
  patient_id  uuid not null references public.patients (id),
  template_id uuid references public.consent_templates (id),
  treatment_item_id uuid references public.treatment_items (id),
  title       text not null,
  body        text not null,
  signed_at   timestamptz not null default now(),
  signature   text not null,               -- storage path
  witness     text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.appointments (
  id                uuid primary key default gen_random_uuid(),
  patient_id        uuid not null references public.patients (id),
  date              date not null,
  time              time not null,
  duration_min      int not null default 30 check (duration_min between 5 and 480),
  purpose           text not null,
  treatment_item_id uuid references public.treatment_items (id),
  notes             text,
  status            text not null default 'Scheduled' check (status in
                    ('Scheduled', 'Confirmed', 'Checked-in', 'In Chair', 'Completed', 'No-show', 'Cancelled', 'Rescheduled')),
  token             int,
  walk_in           boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);
create index appointments_date_idx on public.appointments (date, time);

-- No double-booking: active appointments may not overlap (single chair).
create extension if not exists btree_gist;
alter table public.appointments add column slot tsrange
  generated always as (tsrange(date + time, date + time + make_interval(mins => duration_min), '[)')) stored;
alter table public.appointments add constraint appointments_no_overlap
  exclude using gist (slot with &&)
  where (deleted_at is null and status not in ('Cancelled', 'No-show', 'Rescheduled'));

create table public.recalls (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  due_date   date not null,
  reason     text not null,
  status     text not null default 'Due' check (status in ('Due', 'Contacted', 'Booked', 'Done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.lab_orders (
  id         uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id),
  work_type  text not null,
  tooth      text,
  shade      text,
  lab        text not null,
  sent_date  date not null,
  due_date   date not null,
  status     text not null default 'Sent' check (status in ('Sent', 'Received', 'Fitted')),
  charge     numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Bill generation
-- -----------------------------------------------------------------------------
create table public.invoices (
  id            uuid primary key default gen_random_uuid(),
  number        text not null unique,
  patient_id    uuid not null references public.patients (id),
  estimate_id   uuid references public.estimates (id),
  date          date not null default (now() at time zone 'Asia/Kolkata')::date,
  discount      numeric(12,2) not null default 0 check (discount >= 0),
  tax_pct       numeric(5,2) not null default 0,
  notes         text,
  cancelled     boolean not null default false,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz,
  constraint cancel_needs_reason check (not cancelled or length(trim(coalesce(cancel_reason, ''))) > 0)
);
alter table public.estimates
  add constraint estimates_invoice_fk foreign key (invoice_id) references public.invoices (id);

create table public.invoice_items (
  id                uuid primary key default gen_random_uuid(),
  invoice_id        uuid not null references public.invoices (id),
  description       text not null,
  tooth             int,
  qty               int not null default 1 check (qty > 0),
  unit_price        numeric(12,2) not null check (unit_price >= 0),
  discount          numeric(12,2) not null default 0 check (discount >= 0),
  treatment_item_id uuid references public.treatment_items (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices (id),
  receipt_no  text not null unique,
  date        date not null default (now() at time zone 'Asia/Kolkata')::date,
  amount      numeric(12,2) not null check (amount > 0),
  mode        text not null check (mode in ('Cash', 'UPI', 'Card', 'Bank Transfer')),
  ref         text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- Server-side numbering for invoices / estimates / receipts (never editable).
create or replace function public.tg_doc_number() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text := tg_argv[0]; col text := tg_argv[1];
begin
  if tg_op = 'INSERT' then
    if col = 'number' then new.number := public.next_number(k);
    else new.receipt_no := public.next_number(k); end if;
  elsif (col = 'number' and new.number is distinct from old.number)
     or (col = 'receipt_no' and new.receipt_no is distinct from old.receipt_no) then
    raise exception 'Document numbers cannot be changed';
  end if;
  return new;
end $$;
create trigger invoices_number  before insert or update on public.invoices  for each row execute function public.tg_doc_number('inv', 'number');
create trigger estimates_number before insert or update on public.estimates for each row execute function public.tg_doc_number('est', 'number');
create trigger payments_number  before insert or update on public.payments  for each row execute function public.tg_doc_number('rcpt', 'receipt_no');

-- Totals & balance (part-payments)
create or replace view public.invoice_totals with (security_invoker = true) as
select i.id as invoice_id, i.patient_id,
       coalesce(s.sub, 0)                                         as subtotal,
       i.discount,
       round((coalesce(s.sub, 0) - i.discount) * i.tax_pct / 100, 2) as tax,
       round((coalesce(s.sub, 0) - i.discount) * (1 + i.tax_pct / 100), 2) as total,
       coalesce(p.paid, 0)                                        as paid,
       round((coalesce(s.sub, 0) - i.discount) * (1 + i.tax_pct / 100), 2) - coalesce(p.paid, 0) as balance,
       case when i.cancelled then 'Cancelled'
            when coalesce(p.paid, 0) = 0 then 'Unpaid'
            when coalesce(p.paid, 0) >= round((coalesce(s.sub, 0) - i.discount) * (1 + i.tax_pct / 100), 2) then 'Paid'
            else 'Partially Paid' end                             as status
from public.invoices i
left join (select invoice_id, sum(qty * unit_price - discount) sub from public.invoice_items where deleted_at is null group by 1) s on s.invoice_id = i.id
left join (select invoice_id, sum(amount) paid from public.payments where deleted_at is null group by 1) p on p.invoice_id = i.id
where i.deleted_at is null;

-- -----------------------------------------------------------------------------
-- Attachments (files live in Storage bucket "patient-files")
-- -----------------------------------------------------------------------------
create table public.attachments (
  id           uuid primary key default gen_random_uuid(),
  patient_id   uuid not null references public.patients (id),
  name         text not null,
  kind         text not null check (kind in ('IOPA', 'OPG', 'CBCT', 'Photo', 'Lab report', 'Other')),
  tooth        int,
  date         date not null,
  tag          text not null default '' check (tag in ('', 'Before', 'After')),
  storage_path text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  deleted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Audit log (append-only)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  at          timestamptz not null default now(),
  user_id     uuid default auth.uid(),
  role        public.app_role default public.current_role_name(),
  action      text not null check (action in ('create', 'update', 'delete', 'cancel', 'print')),
  entity      text not null,
  entity_id   uuid,
  patient_id  uuid,
  detail      jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  deleted_at timestamptz
);
create index audit_logs_patient_idx on public.audit_logs (patient_id, at desc);

create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  act text;
  pid uuid;
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  if tg_op = 'INSERT' then
    act := 'create';
  elsif new.deleted_at is not null and old.deleted_at is null then
    act := 'delete';
  else
    act := 'update';
    if tg_table_name = 'invoices' then
      if (rec ->> 'cancelled')::boolean and not (to_jsonb(old) ->> 'cancelled')::boolean then
        act := 'cancel';
      end if;
    end if;
  end if;
  pid := case when tg_table_name = 'patients' then (rec ->> 'id')::uuid
              else nullif(rec ->> 'patient_id', '')::uuid end;
  insert into audit_logs (action, entity, entity_id, patient_id, detail)
  values (act, tg_table_name, (rec ->> 'id')::uuid, pid,
          case when tg_op = 'UPDATE' then
            (select jsonb_object_agg(k, v) from jsonb_each(to_jsonb(new)) as e(k, v)
              where v is distinct from (to_jsonb(old) -> k) and k not in ('updated_at'))
          else null end);
  return coalesce(new, old);
end $$;

-- Explicit print logging from the client
create or replace function public.log_print(p_entity text, p_entity_id uuid, p_patient_id uuid)
returns void language sql security definer set search_path = public as $$
  insert into audit_logs (action, entity, entity_id, patient_id) values ('print', p_entity, p_entity_id, p_patient_id);
$$;

-- -----------------------------------------------------------------------------
-- Receptionist-safe medical alert badges (labels only, no clinical notes)
-- -----------------------------------------------------------------------------
create or replace function public.patient_alerts(p_patient_id uuid)
returns table (label text, level text)
language sql stable security definer set search_path = public as $$
  with last_visit as (
    select v.id, x.allergies from visits v
      left join medical_history_extra x on x.visit_id = v.id and x.deleted_at is null
     where v.patient_id = p_patient_id and v.deleted_at is null
     order by v.visit_no desc limit 1)
  select 'Allergy: ' || lv.allergies, 'red' from last_visit lv
   where coalesce(trim(lv.allergies), '') <> '' and public.is_staff()
  union all
  select case mh.condition when 'diabetes' then 'Diabetic' when 'bp' then 'BP'
              when 'others' then 'Others' else initcap(mh.condition::text) end,
         case when mh.condition in ('diabetes', 'bp', 'cardiovascular') then 'red' else 'amber' end
    from medical_history mh join last_visit lv on lv.id = mh.visit_id
   where mh.present and mh.deleted_at is null
     and public.is_staff()
$$;

-- -----------------------------------------------------------------------------
-- Triggers: timestamps on every table, audit on business tables
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'clinic_settings', 'patients', 'visits', 'medical_history', 'medical_history_extra', 'dental_history',
    'clinical_exams', 'tooth_findings', 'vitals', 'investigations', 'diagnoses',
    'procedures_master', 'medicines_master', 'rx_templates', 'consent_templates',
    'treatment_plans', 'treatment_items', 'treatment_sessions', 'estimates', 'estimate_items',
    'prescriptions', 'prescription_items', 'consents', 'appointments', 'recalls', 'lab_orders',
    'invoices', 'invoice_items', 'payments', 'attachments']
  loop
    execute format('create trigger %1$s_stamp before insert or update on public.%1$I
                    for each row execute function public.tg_stamp()', t);
    if t not in ('profiles', 'clinic_settings') then
      execute format('create trigger %1$s_audit after insert or update on public.%1$I
                      for each row execute function public.tg_audit()', t);
    end if;
  end loop;
end $$;

-- =============================================================================
-- Row Level Security
--   doctor        : full read/write on everything
--   receptionist  : Patient Details (step 1), visits, appointments, recalls,
--                   bills & payments; READ-ONLY treatment plans & estimates;
--                   NO clinical notes / diagnosis / medical history rows
--                   (alert badges via patient_alerts()).
--   Nobody can hard-DELETE: soft delete by setting deleted_at.
-- =============================================================================
do $$
declare t text;
begin
  -- Enable RLS everywhere
  foreach t in array array[
    'profiles', 'clinic_settings', 'number_counters', 'patients', 'visits', 'medical_history', 'medical_history_extra',
    'dental_history', 'clinical_exams', 'tooth_findings', 'vitals', 'investigations', 'diagnoses',
    'procedures_master', 'medicines_master', 'rx_templates', 'consent_templates', 'treatment_plans',
    'treatment_items', 'treatment_sessions', 'estimates', 'estimate_items', 'prescriptions',
    'prescription_items', 'consents', 'appointments', 'recalls', 'lab_orders', 'invoices',
    'invoice_items', 'payments', 'attachments', 'audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke delete on public.%I from anon, authenticated', t);
  end loop;

  -- Doctor-only clinical tables
  foreach t in array array[
    'medical_history', 'medical_history_extra', 'dental_history', 'clinical_exams', 'tooth_findings', 'vitals',
    'investigations', 'diagnoses', 'treatment_sessions', 'prescriptions', 'prescription_items',
    'consents', 'lab_orders', 'attachments', 'rx_templates']
  loop
    execute format('create policy doctor_all on public.%I for all to authenticated
                    using (public.is_doctor()) with check (public.is_doctor())', t);
  end loop;

  -- Shared front-desk tables: both roles read & write
  foreach t in array array['patients', 'visits', 'appointments', 'recalls', 'invoices', 'invoice_items', 'payments']
  loop
    execute format('create policy staff_select on public.%I for select to authenticated using (public.is_staff())', t);
    execute format('create policy staff_insert on public.%I for insert to authenticated with check (public.is_staff())', t);
    execute format('create policy staff_update on public.%I for update to authenticated
                    using (public.is_staff()) with check (public.is_staff())', t);
  end loop;

  -- Read-only for receptionist, writable by doctor
  foreach t in array array['treatment_plans', 'treatment_items', 'estimates', 'estimate_items',
                           'procedures_master', 'medicines_master', 'consent_templates', 'clinic_settings']
  loop
    execute format('create policy staff_select on public.%I for select to authenticated using (public.is_staff())', t);
    execute format('create policy doctor_write on public.%I for insert to authenticated with check (public.is_doctor())', t);
    execute format('create policy doctor_update on public.%I for update to authenticated
                    using (public.is_doctor()) with check (public.is_doctor())', t);
  end loop;
end $$;

-- Profiles: everyone sees themselves; doctor manages staff
create policy self_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_doctor());
create policy doctor_manage on public.profiles for all to authenticated using (public.is_doctor()) with check (public.is_doctor());

-- Counters are touched only through next_number() (security definer)
-- -> no policies = no direct access.

-- Audit log: doctor reads, nobody updates; inserts happen via triggers / log_print()
create policy doctor_read on public.audit_logs for select to authenticated using (public.is_doctor());
revoke insert, update on public.audit_logs from anon, authenticated;

grant execute on function public.patient_alerts(uuid), public.log_print(text, uuid, uuid),
  public.is_doctor(), public.is_staff(), public.current_role_name() to authenticated;

-- -----------------------------------------------------------------------------
-- Storage bucket for X-rays, photos, signatures (private)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public) values ('patient-files', 'patient-files', false)
on conflict (id) do nothing;
create policy "doctor files" on storage.objects for all to authenticated
  using (bucket_id = 'patient-files' and public.is_doctor())
  with check (bucket_id = 'patient-files' and public.is_doctor());

-- Single settings row
insert into public.clinic_settings (clinic_name, tagline)
values ('Gowsalya Dental Care', 'Gentle care for healthy smiles');
