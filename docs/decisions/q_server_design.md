---
id: q_server_design
kind: question
status: open
origin: ai-unreviewed
human_input: in_2789, in_2790, in_2794, in_4137
date: 2026-12-14
depends_on:
alternative_to:
---
# How is the whole server designed and built, together, later?

The human's direction (`in_2789`): the server is designed and built **all together, later**, not piece by piece. A help-request endpoint on its own was weighed and put off (`in_2788`): the pieces share one host, one database, one sign-in and one set of limits, so each built alone would be redone. Until then the app works without it: a help request is saved as a file, or made into a mail when `support.email` is set (`shared/settings.ts`; `platform/help-send.ts`), and usage events stay on the page. This entry lists what the design has to cover and what is already known, so nothing is lost; it decides nothing.

## What the server must do (from the entries that need it)

1. **Accounts and sign-in:** email with password and magic links, no Apple or Google (`dec_accounts_and_entitlement`, `in_2783`).
2. **Entitlement:** the server decides it and gives a signed token the page keeps for 7 days offline; a lapse is read-only with export (`dec_base_plan_and_trial`, `prin_work_never_hostage`, `dec_protection_stack`).
3. **Trial-reuse checks:** a verified email, `+tag` and dot normalising, disposable domains, a device and network risk score, a phone check only when suspicious; friction and a gentle offer, never a hard block (`in_2783`).
4. **Billing:** Stripe (`in_2784`), behind the thin interface of `docs/business/launch_plan.md` (`startCheckout`, `changePlan`, `cancel`, `portalLink`, an inbound event); webhooks move the subscription state. Stripe is not a merchant of record, so sales tax and VAT are ours (flagged in `dec_accounts_and_entitlement`); the launch plan still says Paddle first.
5. **Projects:** the server is home; a save is done when the server confirms and the browser keeps a copy until then (`dec_server_is_home`), with the same four calls as `platform/store.ts` (`list`, `get`, `put` with `baseRev`, `remove`).
6. **Heavy jobs and conversions** (IGES and others) in a worker with the same kernel package (`dec_server_is_home` point 5, `dec_work_placement`), counted against an allowance (`dec_modules_model`).
7. **Help intake:** takes the bundle the page builds now. Pinned here so the page and the server agree: a `POST` of `application/json`, the shape `HelpBundle` version 1 (`interaction/help.ts`: `about`, `message`, `email`, `sentAt`, `build`, `session`, `env`, `viewport`, `tool`, `steps`, `errors`, `attached`, and when ticked `events`, `counts`, `picture` as a data address, `project` as the project file's text), any 2xx is "sent". Open: a size cap (the AI's guess: 10 MB), a rate limit by network address (it is a public write), where the bundle is kept and for how long (the AI's guess: as long as the support case), and how staff are told a request has come.
   **Decided (`in_4137`, `dec_feedback_and_friction`):** no feedback data goes through email. A request goes straight to the server; only employees with admin or other dashboard access read it and respond.
8. **Usage ingest:** a batch of the events of `shared/usage.ts`, anonymous (a session id only), kept 90 days then counts only (`dec_feedback_and_friction`, `in_2784`); not built on the page either (events are only held there now).
9. **The support view:** a help request's bundle shown as the timeline of events with the picture, the machine and a way to open the project, plus the friction counts and the funnel of trial and lapse by environment; an admin page to look up an account, extend a trial and refund (`launch_plan.md`).
10. **Email sending** for receipts, verification, trial ending and failed card (`launch_plan.md` stack). Never help requests or their replies (`in_4137`).

## Open

- **Hosting and shape:** one small service, one database, one queue, a CDN for the page, an object store for files, as `launch_plan.md` suggests (Postgres, R2 or S3, a managed sign-in or a small own one, container workers); the AI's earlier suggestion for the help handler alone was a Cloudflare Worker with R2 and a transactional mail service, not decided. Needs `q_cost_per_user` and the licences recorded first (`docs/licenses.md`).
- **The five contracts** of `launch_plan.md` (identity, catalogue, entitlements, documents, meters and jobs) against the suite idea, which is long-term (`q_suite_pricing_and_costs`); how much is built for the CAD app alone first.
- **Order of building**, and which part is first when the human decides; the AI's reading is accounts with entitlement and projects first (nothing else is worth selling without them), then help intake and usage ingest (small, and they feed the support view), then billing.
- **Self-hosting for development:** a local stub of each call (a folder for bundles) so the page can be tried without a host; it is not a second design.
- **The terms** must describe what the server holds and for how long (`q_legal_review_before_launch`).

**Scope (`in_2794`):** the app's front end and the collection come first; the server, the admin dashboard and how the data is read are for later, when the human has a server.

Open until the human decides to begin the server's design.
