# Gowsalya Dental Care — Clinic Dashboard

A dental clinic management dashboard covering the doctor's full workflow:
**Patient Details → Treatment Plan → Cost Estimation → Medicine (Tablet) → Appointment Booking → Bill Generation**.
The visual language follows the MEDICLIN reference: Manrope, teal `#07767B`, mint `#5DC19E`, pastel KPI cards, a bento grid and 18 px card radius.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ on http://localhost:4173
```

The app opens with seed data: 15 Tamil Nadu patients, a week of appointments, plans, estimates, prescriptions, part-paid bills, lab orders and recalls.
**Settings → Backup & data** can export, import or reset the demo data.

### Roles
Switch roles from the avatar menu at the top right.

| Role | What they get |
|---|---|
| Doctor (Admin) | Everything |
| Receptionist | Patient Details (Step 1 only), Appointment Booking, Bill Generation and payments. Treatment Plan and Cost Estimation are read-only. No clinical notes, diagnosis or medical-history details; alert badges stay visible. |

## Where things are

| Doctor's requirement (spec §0) | Where |
|---|---|
| Patient Details (Name, Age, Occupation, Marital Status, Phone Number, Address) | New patient → Step 1. Profile → Patient Details card. |
| **OP Number** `GDC-YYYY-00001` | Generated when the patient is registered; it can never be edited or reused. Shown in the header, lists, search and every printout. |
| Past Medical History (7 conditions; *Others* needs a note) | Case sheet Step 2. The *Others* note appears on the dashboard banner, the queue alerts and the profile. |
| Dental History (Chief Complaint, HPI, Past Dental History) | Case sheet Step 3 |
| Clinical Examination (9 fields and tooth chart, FDI/Palmer) | Case sheet Step 4. Profile → Dental chart and Clinical Examination cards. |
| Provisional Diagnosis | Case sheet Step 5. Profile card. |
| Treatment Plan → Cost Estimation → Bill Generation | The plan builds the estimate in one click, and an accepted estimate becomes the bill. Nothing is re-typed. |
| Medicine (Tablet) | Prescription editor shows allergy, pregnancy and NSAID warnings, templates, Tamil labels and auto quantity. |
| Appointment Booking | Day, Week, Month and List views, with drag-to-reschedule and walk-in tokens. Blocks double-booking, Sundays, holidays, lunch and after-hours. |
| Bill Generation | Part-payments, receipts, cancellation with a reason, UPI QR on the invoice, and a ledger. |
| Workflow stepper | Profile header (full) and the dashboard queue (mini). |

Other features:
- Ctrl/Cmd + K search by OP Number, name or phone.
- A4 letterhead printouts: case sheet, prescription, estimate, invoice, receipt and consent.
- WhatsApp sharing.
- Audit log in Settings → Audit log.
- Reports with CSV/XLS export.
- Offline AI Assistant (rule-based, role-aware; UI only).
- Integrations placeholders.
- 3D tooth viewer (SVG).
- Session lock after inactivity.
- Dark mode.
- Every recommended module can be switched off in **Settings → Modules**. The doctor's mandatory items cannot be switched off.

Formats: dates DD/MM/YYYY, 12-hour time, Asia/Kolkata time zone, money `₹1,25,000.00`.

## Data: local mode vs Supabase

The UI currently runs on a **local repository** (`src/lib/store.ts`) kept in `localStorage`, so it works with no backend.
All writes go through one `mutate()` function, which also writes the audit entry. OP, invoice, estimate and receipt numbers come from per-year counters that only ever increase.

`supabase/migrations/001_schema.sql` is the production schema from spec §14. It has been applied and exercised against PostgreSQL 16:
- Every table in §14 has a UUID key, `created_at`, `updated_at`, `created_by` and soft delete. Hard `DELETE` is revoked.
- `next_number()` produces OP, invoice, estimate and receipt numbers. It uses a row-locked per-year counter, so numbers are gap-free and never reused.
  - Triggers assign the numbers and reject any edit.
- Row Level Security works by role:
  - Clinical tables (medical history, exam, diagnosis, prescriptions, files and so on) are doctor-only.
  - Patients, visits, appointments, recalls, bills and payments are shared by both roles.
  - Plans, estimates and masters are read-only for the receptionist.
- `patient_alerts(patient_id)` gives the receptionist alert badges (labels only) without exposing the history itself.
- Rules enforced by the database:
  - *Others* needs a note.
  - Cancelling a bill needs a reason.
  - An exclusion constraint prevents double-booking.
  - The `invoice_totals` view computes the balance and status for part-payments.
- An audit trigger on every business table records who, what (changed fields) and when. `log_print()` records printouts.
- A private Storage bucket `patient-files` holds X-rays, photos and signatures.

To switch to Supabase:
1. Create the project.
2. Run the migration (`supabase db push`).
3. Create users and set their `profiles.role`.
4. Put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.
5. Re-implement the functions in `src/lib/store.ts` against `@supabase/supabase-js` (already installed). Pages call only the store, so no screen has to change.

## Deliberate deviations from the spec

| Spec | Built | Why |
|---|---|---|
| Muted text `#7A827F` | `#6B736F` | `#7A827F` fails WCAG AA (4.5 : 1) on white and on the canvas colour |
| shadcn/ui and 21st.dev components | Hand-built components in `src/components/ui` and `src/components/signature` in the same style | Keeps the dependency count low and matches the MEDICLIN look exactly |
| React Three Fiber 3D viewer | SVG viewer (the spec's fallback) | Avoids a ~600 KB 3D runtime for a placeholder feature |
| TanStack Query | `useSyncExternalStore` over the local store | Nothing to fetch in local mode. Add it back with the Supabase repository. |
| Clinic address, phone, GSTIN, UPI ID | Placeholders | Fill them in under **Settings → Clinic profile** before printing |

## Stack
Vite 5 · React 18 · TypeScript (strict) · Tailwind 3 · React Router 6 (hash routing, so `dist/` can be hosted on any static host) · Recharts · Framer Motion · lucide-react · react-hook-form + zod · qrcode · Manrope / Noto Sans Tamil.
