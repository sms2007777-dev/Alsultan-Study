# Sultan Smart Platform

Build a complete, production-ready, full-stack Arabic RTL school management platform for tracking students, attendance, lateness, behavioral violations, positive behaviors, case referrals, and guardian communications.

Core requirements:

1. Complete Lovable Cloud backend (database, authentication, storage, edge functions). No mock data or local storage for primary data.
2. Role-Based Access Control (RBAC): Main Admin, Principal/Vice Principal, Student Counselor, Teachers, Administrative Staff, Students.
3. Seed/configure initial Admin user: Username 'Sultan2020', Phone '0590095626', Temporary password '123456' with mandatory password change on first login.
4. Comprehensive Relational Schema: Users, Roles, Classes, Grades (grades 1 to 6 extensible), Students, Attendance, Lateness, Behavioral Violations, Positive Behavior, Cases & Referral Timeline, Case Actions, Notifications, Parents, Attachments, Audit Logs, SMS/OTP Verification settings.
5. Modules:
   - Modern Arabic RTL responsive dashboard with key metrics, analytics, charts, and dark mode support.
   - Quick attendance and lateness recording per class/student.
   - Violations management with severity levels and referral workflows.
   - Positive behavior system with points and student/class honors board.
   - Case referral pipeline (Admin, Vice Principal, Counselor) with live status and history timeline.
   - Guardian communication via WhatsApp links and real SMS gateway integration configuration (Twilio / Unifonic / Taqnyat SMS API secrets).
   - Reports (Student, Class, School-wide) with print and Arabic PDF/Excel export.
   - Excel import with column validation and preview.
   - Full Audit Log for all security and management actions.
   - Settings page for school identity, academic year, SMS/WhatsApp integration status, and security.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://learnflow-rtl.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4de04f85-d073-4f41-bada-6d1197a7bc21).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
