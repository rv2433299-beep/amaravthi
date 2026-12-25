# Attendance App (Next.js + Supabase)

## 1. Supabase setup
1. Create a Supabase project.
2. Open SQL Editor and run `schema.sql`.
3. Authentication > Users > "Add user": create the first admin (email + password). Copy the user's UUID.
4. Run in SQL Editor:

```sql
insert into departments(name) values ('Production');
insert into profiles(id, full_name, role) values ('<admin-uuid>', 'Admin Name', 'super_admin');
```

## 2. Adding supervisors and workers
For each supervisor:
1. Create an auth user for them (Authentication > Users).
2. Insert their profile with `role = 'supervisor'`, department, and login window:
```sql
insert into profiles(id, full_name, role, department_id, valid_from, valid_until)
values ('<sup-auth-uuid>', 'Ravi', 'supervisor', '<dept-uuid>', now(), '2027-03-31 23:59:59+05:30');
insert into supervisors(name, phone, employee_no, department_id, profile_id)
values ('Ravi', '9999999999', 'SUP001', '<dept-uuid>', '<sup-auth-uuid>');
```
Workers (~6000) can be bulk-imported via Table Editor > Import CSV into `workers`
(columns: employee_no, name, department_id, supervisor_id, is_active).

## 3. Run locally
```bash
cp .env.example .env.local   # fill in URL and anon key
npm install
npm run dev
```

## 4. Deploy to Vercel
Import the repo in Vercel, add the two `NEXT_PUBLIC_SUPABASE_*` env vars, deploy.

## Notes and known gaps (read before production)
- Passwords are handled by Supabase Auth (bcrypt), not Argon2id. Argon2id would need a custom auth layer.
- Admin MFA is not wired in yet. Supabase supports TOTP; it needs an enrol/verify screen.
- Audit trail covers attendance changes only. Extend the trigger to other tables if needed.
- Excel export loads rows into memory; a full-month export for 6000 workers is ~180k rows. Works on Vercel
  Pro (60s limit set in the route), but for very large exports move to a background job.
- Before release, test RLS: log in as supervisor A and try to read supervisor B's workers, and test
  that an expired profile gets no data.
