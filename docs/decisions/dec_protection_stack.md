---
id: dec_protection_stack
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1795, in_1796, in_1809
date: 2026-12-03
depends_on:
  - dec_modules_model: the entitlement token lists modules, and module code is loaded only for entitled accounts
  - dec_platform_web_portable: the one strict Platform interface already has a licence slot; this fills it
alternative_to:
---
# Protecting the product: put the value where a copier cannot reach, and do not chase the rest

The human asked how a browser product can be protected when anyone can read shipped code (`in_1793`, `in_1795`). Approved (`in_1809`):

1. **Real value is server side:** accounts, cloud storage and sharing, and the routes (`dec_routes_server_side`). A copied front end has no service behind it.
2. **Signed, short-lived entitlement tokens** (hours to days) that carry the account's module names, refreshed online, with an **offline grace period** (short; the length is to be settled) so a trip does not lock anyone out. The "is this allowed?" check is in one place (`dec_modules_model`).
3. **Module code is loaded only for entitled accounts**, from signed addresses. **No obfuscation, no anti-tamper** (it raises effort, not security), no source maps in a build, and the repository stays private (the record of decisions is also the dated evidence of what was invented and when).
4. **A merchant of record** (Paddle or Lemon Squeezy; to be chosen) for payments: it takes the chargebacks, fraud screening and sales tax.
5. **Quotas and rate limits on every server job, per account**, so that no one can run up the company's costs. This is the strongest protection and also the fairest limit (`prin_carrot_no_stick`).
6. **Quiet enforcement, a ladder:** a friendly question, a warning, a limit, then a refund and a parting with time to export. Account sharing is met first with a message about the team option. One trial per person, by light checks.
7. **Law and brand:** trademark the name, copyright notices, terms, readiness for takedowns of clones. **Talk to a patent attorney before any public launch or demo**: public disclosure can destroy patentability (a year of grace in the US, little elsewhere). The interface moat is the easiest to copy (the depth of tuned detail is the real defence, plus routes and trust): `dec_positioning_and_market`.
8. **Local modules (a gear maker) can be copied once loaded; accept that.** The value there is the library, new kinds and polish over time; price them low and look again only if abuse shows (`in_1809`).

Not decided: whether the file format is open (`q_open_file_format`); the wording and the licences (`q_legal_review_before_launch`).

## Rationale

Anything that runs on a customer's machine can be copied, and cracked copies of paid tools have existed for decades; the protection that works is a service people want (storage, routes), a product that improves faster than a copy, and structure that caps what an abuser can cost. This also fits the human's wish never to treat customers as suspects: the same things that protect the company (quotas, server-side value) are the fair limits.
