# What it takes to launch, and how the business layer is built

Status: **the AI's proposal** (`in_1852`), not a decision. Sizes are rough guesses in working days for one person who knows the stack; none is a measurement. The numbers in `cost_model.md` and `growth_and_cashflow.md` are assumptions, and the human's view (`in_1852`) is that much stays unknown until a handful of real users exist. So this plan aims at the shortest path to **learning from real users**, not at the full model.

## 1. The shortest launch (what is in, what waits)

**In (the launch set):**

| # | Piece | Why it cannot wait | Size |
|---|---|---|---|
| 1 | The editor in `next/` at the level the gap audit says is enough to be worth $5 (`handoff 1564`) | Nothing to sell without it | the biggest block; the roadmap holds it |
| 2 | Accounts: sign up, sign in, verify the email, reset the password | Everything is tied to an account | 3 to 5 |
| 3 | Storage of work on the server: save, open, list, delete, rename, version; a safety copy in the browser until the server confirms (`dec_server_is_home`) | The server is the home | 8 to 12 |
| 4 | Trial and subscription: a 14-day trial, no card; a plan page; checkout; the state of the account (trialing, active, past due, cancelled, lapsed) | The product is a subscription (`dec_base_plan_and_trial`) | 8 to 12 |
| 5 | The entitlement token: signed, short-lived, read by the browser (`dec_protection_stack`) | The app asks "is this allowed?" | 3 to 4 |
| 6 | The lapse behaviour: a lapsed account keeps its files and the export (`prin_work_never_hostage`) | A rule, and a legal comfort | 2 to 3 |
| 7 | Export of everything, and account deletion | The way out, and the privacy rules (GDPR, CCPA) | 3 to 4 |
| 8 | Large and legacy import on the server, mesh restore | Part of the pitch (file rescue) | later in the set, after 1 to 7 work |
| 9 | Pages and paper: terms, privacy, refund policy, a support address, a status page | A payment processor asks for them before it goes live | 2 to 3 plus the lawyer (`q_legal_review_before_launch`) |
| 10 | Running it: backups, error reports, a log, an alert when it is down, a cost dashboard | A paid service that loses work is over | 3 to 5 |
| 11 | Measuring: sign-ups, trial starts, trial to paid, churn, storage and compute per account, and where the first 50 came from (`q_first_customer_and_route`) | These numbers settle `q_cost_per_user` and the open questions | 2 to 3 |

**Out of the first release** (each is a later release, and the seam is kept): manufacturing routes (`dec_mvp_no_routes`), modules and their prices (`dec_modules_model`, a concept), the referral and affiliate program, collaboration and teams, AI, a yearly plan, the two-stage trial, a second app. A free viewer-and-sharer page is also out until a share-by-link exists.

**What the human has to settle before the first line of server code:** which cloud (one to three days of reading, cost listed in `cost_model.md`); who writes the server (the human, the AI or a hire); and the lawyer's list. These are the only calls that block the build.

**The order I would build in** (each step is usable alone, so a stop at any point leaves something working): 2, 3, 5, then 4 with 6 (a test card first, the processor in test mode), then 7, 9, 10, 11, then a closed beta of about 20 to 50 people on free accounts, then payments live. The beta gives the first real storage and compute numbers before a price is announced.

## 2. The split: browser and server

`dec_work_placement` already says what runs where **for CAD work** (the editor, the exact rebuild, small imports and exports in the browser; stored work, large imports, mesh restore, routes and AI on the server). The business layer adds a second split, which is **between the platform and the apps**:

- **The browser (one app at a time):** the whole editor, its engine and kernel in a worker, its camera and picking, undo, small imports and exports, the safety copy of unsaved work, and a reader of the entitlement token. It never decides on its own who may do what; it asks the token.
- **The platform (the server, no knowledge of any app):** identity, subscriptions, entitlements, the document store, quotas, the job queue and the meters, email, the admin tools.
- **App servers (the server, one per app, only where an app needs one):** the CAD server's jobs (large rebuild, big imports, mesh restore, later routes) run as workers pulled from the platform's queue. They know the app; the platform does not.

The line that keeps this honest: **the platform never opens a document and never calls a kernel**. It stores bytes with a type and a version, and it counts.

## 3. The generic platform (for a "creative space" of many apps)

The human's idea (`in_1852`): one subscription opens all the apps (writing, spreadsheet, modelling, image, video); extras are added on the same lines as modules. To keep that open at no cost now, the platform is built around **five contracts**, none of which says "CAD":

1. **Identity.** One account, one session across apps. The account is an `account` with `members` from the first day (one member for now), so a team or a family plan later is a new row, not a rebuild.
2. **Catalogue.** Plans, apps and modules are **data** (a table: id, kind `base` or `module`, which app, price, interval, state), not code. A module is a feature name an app registers (`dec_modules_model`: the app asks "is `cad.gears` allowed?"). Adding an app or a module is adding rows and one registration.
3. **Entitlements.** The billing state becomes a **signed token** listing the account, the plan state and the allowed feature names (`dec_protection_stack`). The token is the only thing an app reads. Nothing in an app branches on a plan's name.
4. **Documents.** The platform stores an opaque document: `id`, `owner account`, `app`, `type`, `schema version`, `bytes`, `size`, `created`, `updated`, a version history, a share setting. **The app owns the format** (CAD's `cad-document` JSON, a text file, a sheet). The platform owns who, how big, which version, and who may see it. A cross-app link is a document id.
5. **Meters and jobs.** A job has an app, a kind, an account, an allowance and a cost estimate; the platform queues it, counts it, stops it at the allowance and offers a top-up, never a surprise bill (`dec_modules_model` rule 5). The same meter counts storage.

**Billing sits behind a thin internal interface** (`startCheckout`, `changePlan`, `cancel`, `portalLink`, and an inbound `event` that moves the subscription state). The processor (Paddle first, Stripe later at about 500 payers, `growth_and_cashflow.md`) is an adapter; the subscription state machine is ours. This is the one piece worth being strict about, because a processor change is probable and the state machine is what the rest depends on. Idempotent webhooks, a stored event log, and a nightly reconcile against the processor are the three habits that keep it correct.

**Customer and account management at the start is the processor's, not ours:** use the processor's customer portal for card, invoices, cancel and receipts, and build only a plain "your plan" page (what is paid, what is allowed, how much is used). An admin page for support (look up an account, extend a trial, refund, see state and events) is worth more than anything polished. Build the rest when the first users ask.

**Suite shell:** a launcher (one page: your apps, your recent documents, your plan) is a small web app over the platform. It is built when there is a second app; before that, the CAD app is the product and carries the account menu.

### Honest cautions about the suite

1. **The $5 was costed for CAD alone** (`cost_model.md`). A base that opens writing, sheets, images and video must be re-costed: video and image work are the heavy ones on server time, storage and bandwidth, so they are the first candidates for **modules or allowances**, as the human intends. A single $5 for "everything" is a promise to be checked, not assumed. Needs: `q_suite_pricing_and_costs`.
2. **Five apps are five markets with five incumbents.** Each has competitors with far more resources, and each needs the quality bar that `dec_positioning_and_market` sets for CAD. The platform being generic is cheap; the apps being good is not. The suite is a long-term vision, the first release is one app.
3. **Do not build a plug-in framework before a second app exists.** Build the five contracts above because they are mostly tables and one token, and cost little. Build an app-hosting framework, a shared UI kit or a cross-app clipboard **only when the second app is real**, since a design made for one app is usually wrong for the second.
4. **The first app is also the test of the platform.** The second should be a small one (a notes or text app, say), so the contracts are proven on something that is cheap to be wrong about, before something big is built on them.
5. **One account, one storage allowance across apps** is the simplest and the easiest to explain; it also makes one heavy app eat the others' room. A per-app allowance on a shared total is the likely answer; it is a pricing choice for the human.

## 4. Suggested stack (reasons, not a decision)

All of it behind the contracts above, so each can be swapped:

- **Database:** Postgres (accounts, subscriptions, catalogue, document index, meters, an event log).
- **Blob storage:** an object store (R2 or S3) for document bytes and caches, with the database holding the index.
- **Identity:** a managed service (Supabase Auth, Clerk or similar) or a small own implementation with email links and passkeys; behind the identity contract. Start managed; own it only if cost or control demands.
- **Processor:** Paddle first (merchant of record: it handles sales tax and VAT, which is what the human's tax worry in `in_1830` is about), Stripe later if the saved fee outweighs the tax work (about 500 payers).
- **Jobs:** a queue and container workers (Fargate or similar) that scale to zero; the same kernel package as the browser, so the two give the same answer (`dec_work_placement`, point 7).
- **Web:** the static app from a CDN; the API as one small service. One service, one database, one queue is enough to launch; do not split into many services.
- **Email:** a transactional mail service (receipts, trial ending, failed card, verification).

## 5. The trial and lifecycle, as states

`visitor → trialing (14 days, no card) → [chooses a plan + pays] active → past_due (card fails; grace of a few days, a clear message, nothing deleted) → lapsed (read-only open, export always works) → (returns) active`. `cancelled` is `active` until the period ends, then `lapsed`. **A lapsed account's files are kept** (`prin_work_never_hostage`); how long is a question for the lawyer and for the cost model (a long-kept file costs a few cents a year). Every transition sends one plain email that says what is kept.

## 6. Things to ask or check (not yet answered)

1. Cloud and who writes the server (blocks the build).
2. The lawyer's list (`q_legal_review_before_launch`): terms, privacy, refunds, the licences (OpenCASCADE and each dependency), the assignment of the code to the LLC.
3. Suite pricing and cost: `q_suite_pricing_and_costs`.
4. Whether the closed beta is by invitation, with the cap on its storage and compute set (`q_cost_per_user`).
5. A data-retention rule for lapsed accounts.
6. The meaning of "everything" in the base plan once there is more than one app (all apps with allowances, or CAD plus a chosen set).
