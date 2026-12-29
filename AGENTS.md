<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

<!-- LOVABLE:END -->

- Snapshot behavior cards; hash expiring share tokens to protect immutable guardian reports.

- Keep installability manifest-only unless offline support is requested; home-screen install needs no service worker.
- Store student permit departure time separately from the permit date so reports can display the school's local time without timezone conversion.
- Store exams separately from per-student scores, and derive motivation points from scores so edits adjust totals without duplication.
- Sultan SSO runs server-side under /api/public/sso/sultan (DCR clients cached in sso_oauth_clients, one-time HttpOnly cookie) so no provider token reaches the browser.
- Validate Sultan identity signatures, issuer, audience, expiry, nonce and verified email, and allowlist callback origins before registration so untrusted claims or hosts cannot select a local account.
- Verify email OTP server-side before audit writes; never trust caller-supplied outcomes or actor IDs; keep public responses generic.
- Catalog reads require active assigned roles, achievement reads allow active staff or the student's own records, and restrictive case policies revoke former staff access so removing roles takes effect beyond UI navigation.
- Store class attendance completion apart from absence rows so “no absence” and “not observed” stay distinct.
- Fit follow-up PDF tables by rebuilding at a smaller vector scale until at most two pages, retaining every row and repeating the group header.
- Derive initiative baseline dates from the preceding equal number of school days, skipping weekends and exclusions, and normalize coverage by observed student-days in shared pure metrics helpers so UI and print compare identical data.
- Generate initiative preview and print from one escaped HTML report using existing letterhead data; await fonts and images before printing so both outputs remain consistent and complete.
- Persist violation controls per initiative; use separate violation-only exclusions and eligible-day denominators in shared pure metrics so other indicators and original records stay unchanged.
- Use one domain-to-metric allowlist for initiative results, analysis, daily comparisons and reports to prevent cross-domain indicators from entering displayed results.
- Combine positive behavior and non-revoked badge awards in shared student-day coverage for positive initiatives; retain badge breakdowns and deduplicate coverage so screen, goals and reports agree without exceeding the eligible population.

- Lazy-load school section views and keep shell metadata separate from dashboard history; inactive sections must not trigger dashboard polling, so navigation does not wait for unrelated full-table reads.
- Page attendance and lateness records before constructing row controls; bounded mounted rows prevent mobile browser memory pressure while full-data statistics and selection stay intact.
- Reuse fresh React Query data and coalesce realtime refresh bursts without cancelling in-flight reads; clear cached data on identity changes to preserve account isolation.

- Keep teacher-impact initiative calculations separate from student behavior domains and aggregate actual teacher-owned records and case actions on all eligible school days, so missing absence records cannot hide teacher activity.
- Derive Tanafas outcome execution from actual achievements (every class student × every active indicator) and store only teacher reinforcement overrides per teacher/class/outcome, so the screen and print never drift.
- Keep Tanafas indicator analysis in a dedicated view with pure catalog and student-statement helpers; derive recording status from actual indicator records and scope students to the outcome grade so unrelated achievements never imply completion.
- Tanafas achievement writes ignore duplicate student/indicator pairs, and a database trigger protects saved scores and attribution until deletion; management opens the shared recorded-indicator register so teacher submissions are immediately visible.
- Use the shared print-font helper for print HTML and PDF font embedding, awaiting font loading, so print matches appearance settings.
- Wrap printed table text at whitespace only and fit oversized PDF cells with the shared hook, keeping Arabic words whole.
- Scope Nafes plans by outcome subject and grade, validate scope in shared save logic and a database trigger, and export only a selected subject/grade so unrelated plan items never share one report.
- Capture school archive data in one school-scoped database statement; seal immutable snapshots only after independent attachment copies complete, and keep archive reads lazy so historical preservation never changes live records or slows unrelated sections.
- Read deleted students through a school-scoped management RPC over the existing audit trail; snapshot class and actor labels at deletion and skip exam-ledger writes when a student no longer exists so cascading deletion remains atomic.

- Keep motivation settings in a lazy-loaded dedicated section of general school settings, loading saved values before mounting its form so defaults cannot overwrite existing settings.
- Public stars must apply each student's school motivation start date to positive behavior, badges, normalized exam points and reward deductions inside the database RPC, so published displays follow saved seasons without deleting historical records.
- Use the shared stars grade classifier for independent primary (1–3) and upper (4–6) boards; rank complete groups before limiting public leaders so primary students cannot occupy upper places.
- Derive teacher Nafes reports from distinct teacher-owned student/indicator records in eligible assigned or previously recorded classes; include every active grade/subject indicator so missing submissions stay visible, and reuse the official PDF font and letterhead with report-specific signatures.
- Watch forms use live violations; unique teacher/student entries store edits by violation id, preventing mixed teachers and duplicate forms.
- Guardian dated messages read live records; type-specific templates include only their own record type so messages never mix types.
- Gate every WhatsApp entry point with canSendWhatsApp (src/lib/whatsapp-access.ts) so sender roles stay in one list.
- Keep Nafes test scores independent of motivation and Tanafas achievements; derive only complete outcome measurements through invoker views, freeze recorded matrices, and share pure analysis with reports to preserve history and prevent double counting.
- Standard-test follow-up (standard_* tables, inside Exams) stores only observations; participation, readiness, gaps and stage comparisons derive in src/lib/standard-assessments.ts for screen and reports, comparing matched students only and never treating unrecorded data as zero.
- Free guardian templates live in guardian_message_templates and fill only student/grade/class/school via src/lib/message-templates.ts; record-based dated templates stay separate in guardian-message-templates.ts so manager edits never alter record messages.
- Log guardian WhatsApp link opens in notifications with status opened, never confirmed sent; shared log helpers serve individual, dated, inline and class messages so reporting never claims delivery without a provider callback.
- Class guardian broadcasts open one recipient per user click and fill the shared four template variables separately per student; skip missing numbers and track opened recipients for the current screen only.

- Import Madrasati absence through a school-scoped invoker RPC that preserves existing student/day records; parse files locally and require explicit attendance date, so imports never infer full-day absence or overwrite lateness. Resolve school-owned confirmed aliases before same-class exact and three-part similarity matches; only an explicitly confirmed alias or manual pick may cross classes, without moving students, so external names never become global identity guesses.
