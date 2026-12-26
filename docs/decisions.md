# Design decisions

Durable rationale that doesn't belong in code comments or the README —
mostly *why*, not *what*. Some decisions live in the README instead because
they're better presented alongside the feature they shape: `deleteForMe`
validation and the classifier's fail-open contract/model choice are in
"Status" and "Classifier"; the self-host machine choice is in "Reference
hardware". This file covers everything else.

Update this file when a similar decision gets made — don't recreate a
one-off handoff note for it.

## Baileys over whatsapp-web.js

whatsapp-web.js drives a real headless Chromium via Puppeteer, which is
unnecessary weight for an always-on background host: extra RAM/CPU
overhead, a browser to keep patched, and one more thing that can crash.
Baileys talks the WhatsApp multi-device protocol directly over a WebSocket
— no browser, lighter footprint, and multi-device support is a first-class
concern rather than something bolted onto a web-client automation layer.

## The block/unblock cycle is itself a ban signal

Keeping request frequency low isn't the only ban risk. A recurring
block → wait → auto-unblock pattern is a distinctive automation signature
to Meta's abuse detection, independent of raw request volume — it's a
regular, machine-timed pattern on an account that's supposed to look like a
person occasionally blocking and unblocking a contact by hand.

Automated timed unblock was kept anyway (the simpler manual-unblock
alternative was considered and rejected) — but the unblock scheduler should
add random jitter to its check/unblock timing rather than firing on exact
intervals, as a partial mitigation against that pattern being recognizable.

### Trigger, duration, and jitter (issue #8 design)

- **Trigger**: a block fires the first time a contact's strike count (already
  tracked by `src/store/strikes.ts`) reaches `STRIKE_THRESHOLD` (default
  **3**) *and* they have no currently-active block row
  (`SELECT ... FROM blocks WHERE contact_id = ? AND unblocked_at IS NULL`).
  Checked right after `moderation-pipeline.ts` records a strike, inside the
  same per-contact `serialize()` chain `handleBurst` already uses — no
  separate idempotency guard needed at this layer, since two bursts for the
  same contact already can't run concurrently.
- **Duration**: `BLOCK_DURATION_MS` (default **24h**) plus jitter of
  `± BLOCK_JITTER_MS` (default **4h**, so 20–28h), computed once at block
  time and stored as `unblock_at` on the `blocks` row. The jitter lives in
  *when a block ends*, not in how often the scheduler looks — that's what
  actually varies the pattern an outside observer (or WhatsApp's abuse
  detection) would see.
- **Growing durations** (opt-in, `BLOCK_BACKOFF`, off by default so
  the fixed duration above stays the behavior): a repeat offender's blocks
  grow from `BLOCK_BACKOFF_BASE_MS` (3h) by `BLOCK_BACKOFF_FACTOR` (2)
  per recent block — 3h, 6h, 12h, 24h… — capped at
  `BLOCK_BACKOFF_MAX_MS` (7d). "Recent" is derived from the existing
  `blocks` rows (no new column): the chain of earlier blocks, each starting
  less than `BLOCK_BACKOFF_RESET_MS` (7d) after the previous one ended.
  A longer clean gap resets the contact to the first step. In this mode jitter
  is capped at a quarter of the block so a short first block can't roll near
  zero; fixed-duration blocks keep the full `BLOCK_JITTER_MS`.
- **Scheduler**: a poll loop, not a per-block `setTimeout` — timers don't
  survive a process restart, and this needs to run for a day at a time on a
  host that may restart. Every `UNBLOCK_POLL_INTERVAL_MS` (default
  **2 min**), check for rows where `unblock_at <= now() AND unblocked_at IS
  NULL`. The poll cadence itself doesn't need its own jitter — the
  already-randomized `unblock_at` is the signal that matters; the poll is
  just how promptly a due unblock gets noticed. A tick still running when
  the next one is due is skipped rather than overlapped, and a caller can
  await any tick already in flight before shutting down — see
  `src/pipeline/unblock-scheduler.ts`.
- **Idempotency**: calls `updateBlockStatus(jid, 'unblock')` *before*
  `UPDATE blocks SET unblocked_at = ? WHERE id = ? AND unblocked_at IS NULL`
  — action first, record second, not the other way around. An earlier draft
  of this design had it reversed (claim the row, then call the API), but
  that fails closed: if the API call then throws, the row would already
  read as resolved with no way left to retry it, leaving the contact
  blocked forever. Calling the API first means a failed call just leaves
  the row alone for the next tick to retry (see AGENTS.md "Error
  handling" — never record an external action as done before it's
  confirmed). The remaining race this doesn't fully close — two overlapping
  ticks both calling `unblock` on the same contact before either marks the
  row — is harmless, since unblocking an already-unblocked contact is a
  no-op on WhatsApp's side; `markUnblocked`'s `changes === 0` return just
  tells the second caller it was redundant.
- The `blocks` table itself (`blocked_at`/`unblock_at`/`unblocked_at`) is the
  audit trail for block state changes — no separate `audit_log` entry needed
  for a block/unblock event, unlike message-level actions.

## Self-host over cloud

Decided early and not revisited: this runs on the user's own spare
hardware, not a cloud VM. Zero recurring cost, no inbound ports to expose or
firewall (the process only makes outbound connections — the WhatsApp
WebSocket and local/outbound calls to the LLM — so there's nothing to
listen on), and full control over where the `auth_info/` session keys
physically live rather than trusting a third party with them. See README
"Reference hardware" for which machine and why.

## State & audit log via SQLite

The three stores from README's "Architecture" — strike counts,
block records, and a message/classification audit log — all live in
SQLite, for one reason worth calling out: once a message is actually
deleted via `deleteForMe`, the audit log is the *only* remaining record of
what it said and why it was acted on. This is also why `AGENTS.md`'s
error-handling rule insists on logging classifier failures, not just
successes — the log needs to be trustworthy in both directions.

## Media messages are out of scope for now

Images and voice notes aren't classified — text only, for now. Revisit
explicitly if/when multimodal classification is worth the added complexity
and (for a CPU-only host) the added inference cost; don't silently expand
scope to cover media without deciding this again first.

## The user's own messages are stored as classifier context

The classifier used to see only the contact's side of a chat, so banter
("you clown" answered by "lol shut up") looked one-sided and got flagged.
Text messages the user sends to a monitored contact from their own phone are
now logged to the audit log (`direction: 'me'`, action `outgoing`, never
classified or acted on) so history reads as a real two-sided conversation.

- **This socket's own sends are never recorded.** The bot's warning replies
  come back as an `echo` delivery (`src/pipeline/delivery.ts`), so the same
  guard that keeps `extractIncomingMessage` from re-classifying our warnings
  also keeps them from being recorded as the user's words. Messages the user
  sent during an outage are recorded on reconnect (see
  [Catching up after an outage](#catching-up-after-an-outage)).
- **Warnings are labeled apart in the prompt** (`Me (automated warning, not
  written by me)`), since they share `direction: 'me'` with the user's own
  messages.
- **Rows carry the message's own timestamp**, not the time they were logged,
  so a slow CPU-only classification finishing after the user's reply can't
  reorder the history.
- **Privacy cost:** the user's side of every monitored chat now sits in
  `*.sqlite*` (already gitignored) alongside the contact's. Rows are only
  written for contacts on the roster, and only text.

## Edited messages are reclassified

A message that passes and is then edited into something harmful used to slip
through, since only `messages.upsert` fed the buffer. Baileys surfaces an
edit as a `messages.update` carrying `editedMessage`, keyed to the original
message id, so `extractEditedMessage` turns it into the same buffer-ready
shape and the pipeline treats it as a new message. A flagged edit is deleted
via the original key.

- **The edit's timestamp is passed to `deleteForMe`**, not the original
  message's, which an edit event doesn't carry. Untested against a real
  edit-then-delete; check it on the first live flagged edit.
- **No dedupe by message id.** The audit log has no message-id column, so a
  re-delivered edit would be classified twice. Adding one is a migration;
  deferred until a duplicate delivery is actually observed.
- **The user's own edits are ignored** (unless `TEST_ALLOW_SELF`), like the
  user's own messages are for classification.

## Manual override channel (issue #9)

The pause/status/unblock routines exist (`src/override/manual-override.ts`),
but **WhatsApp self-chat commands are not, and won't be, the way to drive
them.** The issue's own follow-up comment called this out directly: a
`!pause`-style chat command is too primitive a control surface — no room
for things like rate limiting or a real view into what's happening, and it
doesn't compose with an actual UI. The plan instead, tracked as
[#29](https://github.com/BSoDium/WhatsApp-curtain/issues/29), is
a small web app hosted by the same process, reachable only over the
self-host's VPN — see "Web control app: Tailscale identity headers (issue
#29)" below for that app and what actually calls `runCommand()`.

An earlier version of this feature did parse `!pause`/`!resume`/`!unblock`/
`!status` out of the self-chat and reply there; it was removed for the
reason above, not because the routines themselves were wrong:

- **Pausing skips the pipeline entirely** rather than routing through
  shadow mode: no classification, no audit-log entry, nothing pushed to the
  buffer. `status` still works while paused since it reads the strike/block
  stores directly, not the buffer.
- **Pause state is in-memory only**, reset on restart. A restart already
  means someone is actively working on the host, so there's no scenario
  where losing the pause flag surprises anyone — persisting a flag whose
  whole purpose is a temporary human override would be the actual surprise.
- **`unblock` bypasses the jittered schedule but reuses its exact
  unblock-then-mark-resolved ordering** (`src/pipeline/unblock-scheduler.ts`'s
  `runTick`): call `actions.unblock` first, only mark the local block record
  resolved if that succeeds. A failed WhatsApp call must leave the block
  record active for a later retry (manual or scheduled), not silently
  "succeed" locally while the contact stays blocked on WhatsApp.

Both of these still apply verbatim to whatever ends up calling
`runCommand()`.

## Multi-contact moderation roster (issue #32)

Originally this ran against exactly one `TARGET_CONTACT_JID` env var. The
pipeline, buffer, and all three SQLite stores were already parameterized by
`contactId` throughout — only `index.ts`'s wiring and
`manual-override.ts`'s constructor-bound target and global `paused` flag
carried the single-contact assumption, so extending to many contacts was a
wiring change, not a rearchitecture.

**Roster is a new `monitored_contacts` table** (`contact_id`,
`escalation_enabled`, `added_at`), managed entirely through the control
app's picker — there is no env-var equivalent of `TARGET_CONTACT_JID`
anymore, and no migration path from it: this is pre-release with no real
users to migrate, so the env var was removed outright rather than kept as a
deprecated fallback. A consequence worth being explicit about: without
`WEB_CONTROL_PORT` configured, there is no way to add a contact to the
roster, so the moderator does nothing at all — this is intentional, not an
oversight, but it means the control app changed from optional to required
for this build to be useful.

**Escalation is per-contact and gates only the block step.** Disabling it
(`escalation_enabled = 0`) still lets `moderation-pipeline.ts` classify,
delete-for-me, warn, record strikes, and audit-log every message exactly as
before — `maybeBlockContact` just returns early instead of calling
`block()`/`createBlock()`. This matters because a contact you can't afford
to actually block on WhatsApp (the reason the toggle exists) still
benefits from the rest of the moderation, and because an inconsistent
strike count would make re-enabling escalation later behave surprisingly.

`isEscalationEnabled` defaults to **false** (not true) for a contactId with
no roster row at all — the only way `maybeBlockContact` reaches that case is
a contact removed from the roster while a burst for them was already
buffered or in flight (roster membership is checked before buffering, but
`removeMonitored` doesn't cancel work already queued for a contact). Failing
toward *not* blocking is the safe direction for that race: blocking someone
who was already removed (or who had escalation off) is a real, hard-to-undo
action, while skipping a block just leaves the existing strike/delete/warn
path to handle it on the next message.

**Removing a contact from the roster keeps its history.** `removeMonitored`
only deletes the roster row — strikes, blocks, and audit-log rows for that
`contact_id` are untouched, matching this project's existing principle that
the audit log is the permanent record (see "State & audit log via SQLite"
above). Re-adding the same contact later picks up wherever its strike count
already was.

**Known limitation, not yet solved:** `src/whatsapp/contact-directory.ts`
keys contacts by whatever id each Baileys event reports (the same id space
`moderation-pipeline.ts` already keys off `msg.key.remoteJid`), and does not
cross-reference Baileys 7's split `@lid`/`@s.whatsapp.net` id spaces for the
same underlying person — there's no documented stable mapping between them
in this Baileys version. In practice this means the same real contact could
theoretically appear as two different roster entries if WhatsApp ever
routes their messages under both forms. Revisit if that's observed to
actually happen.

**The directory is persisted (`contacts` table), not in-memory.** Baileys
only emits `messaging-history.set` (the phone's synced address book) on a
contact's very first login — a reconnect that reuses an existing
`auth_info/` session never re-fires it. An in-memory directory therefore
started empty on every restart, and the picker only ever filled back in as
people happened to message again, which is the wrong UX for "browse my
whole contact list." Persisting means a contact learned once, however that
happened, stays known across restarts, and the roster only grows over time
instead of resetting.

**`connectWhatsApp` sets `syncFullHistory: true`.** WhatsApp's multi-device
protocol has no request/response "list all contacts" call — everything is
event-driven, and the one bulk sync (`messaging-history.set`) only fires
once, at the moment a device is freshly linked (QR scan). Without this
flag that one-time sync is a recent/trimmed window; with it, it's the
phone's complete history. It only matters at link time — a reconnect using
an existing `auth_info/` session never re-requests history, full or not —
so getting a complete initial contact list means deleting `auth_info/` and
re-scanning the QR code at least once with this flag already in place.

## Control panel: full contact list + slide-in detail panel

The original picker+tabs control-panel UI (see "Web control app" below) was
replaced after real usage surfaced it as bad UX: a bare search box with no
visible results until you'd already focused it, no guidance text, and a
numeric search that silently failed because Baileys JIDs never contain the
`+` a user naturally types when searching a phone number. The redesign,
styled after WhatsApp's own chat list:

- **The full contact directory is the default view**, not just the
  monitored roster — one scrollable list, avatar + name + a relative
  "Last contacted" subtitle, sorted most-recently-contacted first. A switch
  on each row directly toggles moderation on/off (`POST`/`DELETE
  /api/roster`), replacing the old add-then-separately-remove flow.
- **The list pane is always exactly 50% of the viewport** (floored at a
  `--list-min-width: 500px`, below which the whole layout collapses to a
  single full-width column — see the `1000px` media query, `2×` the floor).
  Centered while browsing; clicking a row (not the switch) docks it flush
  left and opens a detail panel in the other 50% — an explicit width on
  each side, not flex-grow distributing space between them, so neither can
  ever encroach on the other. Below the `1000px` floor the detail panel
  becomes a full-screen overlay with a back button instead, replacing the
  old tab-strip-of-monitored-contacts model outright, since only one
  contact's detail is ever open at a time regardless of how many are
  monitored. The panel drops the old separate "stop monitoring" button —
  the same on/off switch, mirrored at the top of the panel, already covers
  it. This layout is tuned for desktop; the sub-`1000px` floor is a usable
  fallback, not a tuned mobile experience yet.
- **Panel controls are always rendered, never hidden.** A contact that
  isn't monitored yet still shows the full strikes/block/paused/escalation/
  unblock layout — just `disabled` (and dimmed via the existing
  `button:disabled`/`.switch:disabled` styling) rather than replaced with a
  bare guidance paragraph. An empty-looking panel read as broken; disabled
  controls read as "not turned on yet," and flipping the monitor switch
  just lifts the `disabled` attributes in place rather than swapping the
  panel's markup out from under the user.
- **Search matches name by substring and number by digits-only
  comparison** (`query.replace(/\D/g, '')` against `id.split('@')[0]`) so a
  query like `+33769300481` still matches a JID that has no `+` in it.
- **Avatars are generated initials, not real photos**, deliberately: real
  WhatsApp profile photos would need a fetch+cache layer and a proxy route
  (Baileys' `profilePictureUrl(jid)` isn't something you can safely call
  once per contact for a whole list without rate-limiting), which is
  meaningfully more backend work than this redesign's scope. The avatar
  markup is isolated in its own `renderAvatar()` function specifically so a
  later photo feature can swap its internals without touching row/panel
  layout. **Since implemented** — see "Real WhatsApp profile photos: lazy,
  bounded, proxied" below; initials remain the fallback whenever there's no
  photo or its lookup fails.
- **The subtitle is a timestamp only, never a message preview** — showing
  what someone actually said, for a contact that isn't even being
  moderated yet, is a bigger privacy footprint than this app should default
  to.

**`contacts.last_message_at` is a one-off `ALTER TABLE` migration, not
folded into `CREATE TABLE IF NOT EXISTS`.** This project's stated
"pre-release, no migrations" stance (see "Multi-contact moderation roster"
above) is specifically about roster/env-var concepts that are fine to drop
outright — it was never meant to justify silently losing a `contacts` table
a user can only repopulate by actually relinking their WhatsApp device via
QR code. `getDb()` checks `pragma_table_info('contacts')` for the column
and adds it if missing, once, right after creating the schema.

**`last_message_at` is seeded two ways**: `messaging-history.set`'s `chats`
array (each entry's `conversationTimestamp`) backfills it once at link time
for every contact synced before this feature existed, and every live
`messages.upsert` event (either direction — sending or receiving both
count as "contacted") advances it from then on, always taking the `MAX` of
old vs. new rather than last-write-wins, so an out-of-order event can never
regress it. This tracking is deliberately separate from the moderation
pipeline's own `messages.upsert` handling in `index.ts` (which only
processes monitored contacts) — this one runs for every contact, since the
whole point of the list is to show *everyone*, not just who's being
moderated.

**The open/close animation is sequenced (slide, then fade), not
simultaneous.** The first pass animated the list pane's centering via
`margin: 0 auto` → `margin: 0` and the detail pane's reveal via `width: 0`
→ `50%` at the same time — `auto` has no defined interpolation for a CSS
transition (it just snaps), so the list wasn't actually animating at all,
and the detail pane's width-reveal alone read as the viewport "uncovering"
a static box rather than anything sliding. Fixed by expressing the list
pane's position as an explicit `margin-left` (`25%` closed — the space
that centers a 50%-wide box — `0` open, both concrete values, so the
transition is well-defined) and adding a `transition-delay` to the detail
pane's *opacity* equal to its own width transition's duration: the space
opens immediately (in the same beat as the list sliding out of it), and
only once that's finished does the content — invisible until then — fade
in. The opacity lives on `.detail-pane` itself (the persistent element
`app.js` only ever changes the `innerHTML` of) rather than on the
freshly-recreated `.detail-pane__inner`, since a transition only plays
across a genuine before/after change on the *same* element — a brand-new
element born already-styled never gets one, but a persistent parent's
opacity change visually cascades to whatever was just inserted into it
regardless of timing.

## Web control app: Tailscale identity headers (issue #29)

**Partially superseded.** This entry's auth mechanism (the
`CONTROL_SERVER_TOKEN` shared secret + cookie described below) was replaced
by a `whois`-based design and then, after that design turned out not to
work, reverted to header-only trust with no token at all — see "Web control
app: back to trusting the header (issue #29, twice revisited)" below for
what's actually in place today. Kept here for the reasoning trail: why a
second factor seemed necessary at the time, and the CSRF analysis it
produced, most of which still holds even though the token itself is gone.

`src/web/control-server.ts` is the control surface #9 needed: a static
page plus a JSON API in front of `manual-override.ts`'s per-contact
pause/resume/unblock routines, `contact-directory.ts`'s known-contacts
list, and the monitored-contacts roster (see "Multi-contact moderation
roster" above). The interesting decision here is
authentication, since "only reachable over the self-host's VPN" is not by
itself a fine-grained enough boundary — anyone else who can reach that VPN
(a guest, another device sharing it) shouldn't be able to pause moderation
or unblock a contact.

**Chosen: trust the `Tailscale-User-Login` header that `tailscale serve`
sets when proxying a tailnet request to a local port.** Tailscale has
already authenticated the connection (tailnet membership itself requires
signing in via the tailnet's own identity provider) before the request
ever reaches this app, so `src/web/tailscale-auth.ts` only has to compare
that header against one allow-listed login (`ALLOWED_TAILSCALE_LOGIN`) —
no login page, no password, no session/cookie handling, and no custom
credential storage to get wrong. Chosen over the two other options raised
in #29:

- **GitHub OAuth SSO** — sound, but strictly more code (OAuth callback
  handling, state parameter, session cookie) for identity Tailscale is
  already providing for free once you're actually using Tailscale day to
  day, which is the case here. Left for later if this ever needs to run
  without Tailscale in front of it — #29 stays open for that.
- **Passkeys/WebAuthn directly** — ruled out for the reason already given
  in #29: relying-party config, credential storage, and origin/HTTPS
  requirements are real security-critical surface, disproportionate to a
  single-user control panel.

**The header alone is not enough, and a review of this feature caught why:**
the loopback bind stops *remote* tailnet peers from reaching the port
directly, but it does nothing about *local* ones — any other process or
user account already on this host can `fetch()` `127.0.0.1:<port>` and set
`Tailscale-User-Login` itself, with no `tailscale serve` and no tailnet
involved at all. Binding to loopback narrows who can reach the port; it
doesn't authenticate who's on the other end of a connection that already
got there.

**So there are two required factors, not one:** the header above, plus a
`CONTROL_SERVER_TOKEN` shared secret (`src/web/control-token-auth.ts`,
constant-time compared) that has to travel with every request via an
`X-Control-Token` header, or a `token` query parameter for the very first
page load. Nothing about a locally-forged `Tailscale-User-Login` header
reveals this token, so the local-forgery path above is closed — an
attacker would need to already have read `CONTROL_SERVER_TOKEN` out of
`.env`, at which point they have host access this app was never going to
defend against anyway (see "`auth_info/` is a credential" below for the
same threshold). The token is deliberately *not* derived from anything
Tailscale sets, since the whole point is that it can't be reconstructed
from the one thing a local forger can already fake.

The bootstrap link (`https://<hostname>/?token=<CONTROL_SERVER_TOKEN>`)
carries that token in cleartext until the page's own script moves it into
`localStorage` and strips the query string — still not something to paste
into chat, a shared note, or persistent shell history. Regenerate
`CONTROL_SERVER_TOKEN` if that link is ever exposed that way (see README
"Web control app").

**`localStorage`, not `sessionStorage`, deliberately.** The original choice
was `sessionStorage` specifically so the token behaved like a one-time
credential — gone the moment the tab closed. In practice that meant
retyping (or re-pasting) the full token link every time the operator
reopened the page in a new tab, which is exactly the kind of friction that
leads to a token getting pasted somewhere it shouldn't. `localStorage`
persists across tabs and reloads until explicitly cleared, trading that
one property (a stolen/shared browser profile keeps a working credential
indefinitely, not just for the current tab's lifetime) for not needing the
link again. Accepted for a single-operator tool on a device only the
operator uses; the two-factor gate (Tailscale identity + this token) is
unchanged either way — a cross-origin page still has no way to read
another origin's `localStorage` any more than its `sessionStorage`, so the
CSRF reasoning below is unaffected by this switch.

`createControlServer(...).listen()` still hardcodes the loopback interface
(`127.0.0.1`) rather than taking a host argument, and that's still
load-bearing: it's what keeps this to a two-factor local check instead of
an internet-facing one, and its documented behavior (`tailscale serve`
overwrites, not merges, inbound `Tailscale-User-*` headers) is still what
makes the first factor meaningful for *remote* tailnet peers. **Verify this
behavior live before enabling on a real deployment** — see README "Web
control app" for the manual check; nothing here has been confirmed against
a running `tailscale serve` yet.

**Docker note:** Compose uses `network_mode: host` for the app so its
loopback is the same one host `tailscale serve` proxies. Ollama remains on
the Compose network and publishes port 11434 on host loopback only; the app
connects to `127.0.0.1:11434`. The app image must include the built
`web/dist` bundle, produced by the Dockerfile's frontend build stage.

State-changing `POST` endpoints (adding a roster contact, pause/resume/
unblock, toggling escalation) additionally require `Content-Type:
application/json`. With `CONTROL_SERVER_TOKEN` in place, that token is the
primary CSRF defense: a cross-origin page has no way to read
`localStorage` or attach `X-Control-Token` itself, so it can't produce a
request this server accepts no matter how it's triggered. The Content-Type
check is a second, independent layer for the case the token is obtained
some other way (e.g. leaked via the bootstrap URL, see above) — it forces a
CORS preflight for any cross-origin request, and since this server never
sends `Access-Control-Allow-Origin`, the browser refuses to send the real
request even with a correct token attached. `DELETE /api/roster/:contactId`
doesn't need the same check: unlike `POST`, `DELETE` isn't a
CORS-safelisted method, so a cross-origin request against it already forces
a preflight regardless of Content-Type — adding the check there would just
be validation for a scenario that can't happen. Neither layer depends on a
session or a CSRF token of its own.

**A `controlToken` cookie, accepted on `GET /` only — fixing a real gap,
not a client-storage bug.** The switch to `localStorage` (above) didn't
actually fix "reloading the page fails" — it only ever helped `app.js`'s
own `fetch()` calls attach `X-Control-Token`. `GET /` itself is a plain
browser navigation, which happens *before* any of this page's JS runs, and
a browser never attaches a custom header to a navigation the way `fetch()`
can — so once the bootstrap link's `?token=` query param is stripped from
the URL (deliberately, so it doesn't linger in the address bar/history),
there was no way left for a plain reload to ever pass `GET /`'s auth check
again, no matter what was in `localStorage`. A cookie is the one credential
type a browser *does* attach automatically to a navigation, which is
exactly the gap here.

`src/web/control-token-auth.ts`'s `verifyControlCookie` reads a
`controlToken` cookie and is accepted **only** by `GET /`, set (and its
expiry refreshed) on every successful load of that route — `/api/*` still
authenticates via `verifyControlToken`'s header/query check exclusively,
completely unchanged. This split matters: a cookie is exactly what a
cross-origin page can also have the browser attach on its behalf (the
classic CSRF vector), whereas the custom header cannot be forged that way
— accepting the cookie on state-changing routes too would quietly undo the
CSRF reasoning directly above this entry. `GET /` itself has no side
effects to protect against CSRF in the first place (loading a page isn't a
mutation), so accepting the cookie there carries none of that risk. The
cookie is `HttpOnly` (this page's own JS never needs to read or set it —
the browser handles the `Set-Cookie` response header and its automatic
replay entirely on its own) and `Secure`/`SameSite=Strict`, with a 400-day
`Max-Age` (the practical ceiling Chrome enforces regardless of what's set)
so it doesn't meaningfully expire sooner than `localStorage` effectively
does.

## Web control app: replacing the header+token with LocalAPI WhoIs (issue #29 revisited)

**Superseded — reverted.** The `whois`-based design below does not work:
live testing found `tailscale whois` returns `peer not found` for a
`tailscale serve`-proxied backend connection's loopback address, even
queried synchronously while the connection was still open, and
`tailscaled`'s own source confirms why (`ipn/ipnlocal/serve.go` has a
`TODO(bradfitz): do the RegisterIPPortIdentity and UnregisterIPPortIdentity
stuff that netstack does` on exactly this proxy path) — the identity
registration `whois` depends on is implemented for `tsnet`-style apps that
terminate the tailnet connection themselves, not for `serve`'s
reverse-proxy-to-a-separate-backend path this app uses. `verifyTailscaleWhoIs`
would have returned `false` for every request in production: fail-closed as
designed, so not a security hole, but a completely non-functional control
app. See "Web control app: back to trusting the header (issue #29, twice
revisited)" below for what replaced it. Kept here, not deleted, for the
reasoning trail — including why it looked right from documentation and
`tsnet` examples alone, and why it needed a live test to catch.

The header+token design above got its first live confirmation: an operator
finishing the Debian install got a 403 whose log line
(`rejected: missing or invalid control token`) showed the
`Tailscale-User-Login` header matching correctly — the open question in the
entry above, about whether `tailscale serve` actually sets that header the
way this app relies on, is resolved for at least one real login. The 403
itself wasn't a bug: `GET /` requires `?token=<CONTROL_SERVER_TOKEN>` on the
very first visit specifically (only that visit sets the `controlToken`
cookie subsequent plain reloads rely on), and the operator had opened the
bare tailnet URL instead. Asked directly, they didn't want the bootstrap
step made clearer — they wanted to know if a token was needed at all.

**Chosen: drop the shared secret. Ask `tailscaled`'s own local API who owns
the connection, per request, instead of trusting a header.** `tailscaled`
exposes `GET /localapi/v0/whois?addr=<ip:port>` over a Unix-socket-only HTTP
API — the same data `tailscale whois` prints. This works for an app sitting
behind `tailscale serve`, not only for a `tsnet`-based node: when `tailscale
serve --bg 4756` proxies a real tailnet request to `127.0.0.1:4756`,
`tailscaled` itself opens that backend connection from an ephemeral local
port it tracks internally, and `whois` on *that specific address* resolves
the real tailnet peer — because `tailscaled`, not this app or the client, is
the one who knows the mapping. `src/web/tailscale-whois-auth.ts` calls this
with `req.socket.remoteAddress`/`remotePort` (the actual observed TCP peer
of the connection carrying the request) on every `GET /` and `/api/*` call,
replacing both `src/web/tailscale-auth.ts` (header trust) and
`src/web/control-token-auth.ts` (the shared secret) — both deleted, not
just unused.

**This closes the same local-forgery gap the token did, without a secret to
manage.** The token existed because the header alone wasn't proof a request
came through `tailscale serve`'s proxy hop rather than some other local
process on this host calling `fetch()` on `127.0.0.1:4756` directly and
setting the header itself. A forged connection like that gets its own,
distinct ephemeral port — one `tailscaled` has no record of proxying
anywhere — so `whois` on it returns no result, and
`verifyTailscaleWhoIs` fails closed. The forger can no longer just know a
header name and value; they'd need `tailscaled` itself to already believe
their specific connection is a live proxied one, which they can't produce
by connecting fresh. **Fail-closed is the whole safety property here**: any
`whois` error, timeout, non-200, malformed body, or absent profile must
resolve to "not authenticated," same as a login mismatch — silently
trusting an unreachable `tailscaled` would recreate the exact hole this
change closes.

**Everything the token/cookie system existed for goes away with it.** No
`?token=` bootstrap link, no `controlToken` in `localStorage`, no
`Set-Cookie` on `GET /`, no distinction between what `GET /` alone accepts
and what `/api/*` requires — there's exactly one check now, and it runs on
every request, not just the first one. The frontend's `web/index.html`
bootstrap script and `web/src/lib/api.ts`'s `getToken()`/`X-Control-Token`
attachment are deleted, not superseded-but-kept, since nothing consumes
them any more.

**Superseded — the CSRF paragraph above** ("With `CONTROL_SERVER_TOKEN` in
place, that token is the primary CSRF defense"): re-examined, since removing
it must not reopen that gap. The token's only actual CSRF-relevant role was
being accepted as a **cookie**, and only on `GET /` — the one path a
cross-origin page could get a browser to attach a credential to
automatically. `GET /` has no side effects and its response isn't
cross-origin-readable, so that exposure was already narrow before this
change. Every state-changing route requires either `Content-Type:
application/json` (POST; not CORS-safelisted, forces a preflight) or is a
`DELETE` (also non-simple) — and this server has never sent
`Access-Control-Allow-Origin`, so the forced preflight already blocks the
real cross-origin request regardless of any token or cookie. Removing the
token also removes its one cookie-shaped CSRF surface; the preflight
mechanism that was actually doing the work for mutating routes is
unchanged. `src/web/control-server.test.ts` asserts no response ever
carries `Access-Control-Allow-Origin`, locking this in.

**Real open risk, not yet resolved by anything above: `tailscaled`'s socket
is normally root-owned, and this app's container runs as UID 1000** — a
documented deployment invariant (see `AGENTS.md`'s "Deployment invariants"),
not incidental. Bind-mounting the host socket into the container
(`compose.yml`) doesn't by itself prove UID 1000 can connect to it.
Untested as of this writing whether `sudo tailscale set
--operator=<host-user>` (mapping to a real host account with UID 1000)
grants `whois` access specifically, rather than just CLI command rights. If
UID 1000 genuinely cannot reach the socket, the fallback — running the
control-server process as root, or as whatever UID the socket allows — is a
real deviation from that invariant requiring an explicit decision, not a
default to apply quietly. See README "Web control app" for the exact
commands to check this on a real host before relying on any of the above.

**Alternative considered and rejected: run the app as its own `tsnet` node**
(a fully self-contained Tailscale node inside the process, using a
userspace WireGuard stack), which is how Tailscale's own Go examples
typically pair with `whois`. Rejected for this codebase specifically
because `tsnet` has no maintained Node.js equivalent — porting would mean
either shelling out to a Go helper binary or losing the guarantee entirely,
neither of which is simpler than calling the existing `tailscaled`'s local
API over its Unix socket, which requires no new process and no language
boundary. It also would have meant giving up `tailscale serve`'s TLS
termination and MagicDNS hostname, both of which this app gets for free
today.

**This alternative is what the rejection above actually should have been
weighed against — not "an app with a shared secret" but "an app trusting the
header alone."** Rejected here for the same reason: no maintained Node.js
`tsnet`, and a Go helper process is a bigger lift than this project's stack
currently justifies. It remains the correct fix if the single-operator
assumption in the next entry ever stops holding.

## Web control app: back to trusting the header (issue #29, twice revisited)

The `whois` design above was verified live before being trusted further —
consistent with this project's own practice of not shipping an unverified
assumption about `tailscale serve`'s behavior a second time. The result was
conclusive: on a real tailnet, hitting a real `tailscale serve` rule
proxying to a plain HTTP server, `tailscale whois <the observed loopback
address:port>` returned `peer not found`, both immediately after the
request and while the connection was still being handled. `tailscaled`'s
own source explains why (quoted in the entry above) — this is a genuine
capability gap in `tailscale serve`'s proxy path, not a permissions issue,
a macOS-vs-Linux difference, or a mistake in how the address was formed.

**Chosen: trust `Tailscale-User-Login` directly, drop `whois` entirely,
keep everything else about the redesign.** `src/web/tailscale-auth.ts`
(deleted in the `whois` change) is restored verbatim — the header-checking
logic itself was never wrong, only the belief that it could be replaced
with something strictly stronger while keeping this exact architecture. What
survives from the `whois` attempt: no `CONTROL_SERVER_TOKEN`, no bootstrap
link, no cookie, no distinction between a first visit and a later one — all
of that was correct and doesn't depend on which identity check backs it.

**The trade-off this reintroduces, made explicit rather than mitigated:**
the loopback bind stops remote access, but any other local process or user
account on this host can still `fetch()` `127.0.0.1:<port>` and set
`Tailscale-User-Login` itself — exactly the gap `CONTROL_SERVER_TOKEN`
existed to close, see "Web control app: Tailscale identity headers" above.
Asked directly, the operator confirmed they are the only account with shell
access to this host, which is the condition under which this gap has no
practical attacker: there's no other local identity for a forged request to
belong to. **This is a property of the deployment, not the code** — if this
host ever gets a second local user account or runs software the operator
doesn't fully trust, this assumption needs revisiting, and the real fix at
that point is the `tsnet`-based approach noted as a rejected alternative
above, not a new shared secret bolted back on.

## Restricting access with a Tailscale Service: replacing the host's own hostname

**Superseded the plain-hostname `tailscale serve --bg 4756` setup above.**
That setup worked, but it exposed the control app under `<host>.<tailnet>.
ts.net` — the host's *own* identity, shared with anything else ever run on
that machine. The operator wanted a real, independently-addressable
service instead: a stable name that doesn't change if the app moves to
different hardware, and doesn't implicitly bundle "this machine" and "this
app" into one URL. [Tailscale Services](https://tailscale.com/docs/features/tailscale-services)
is Tailscale's own answer to exactly that — a named `svc:<name>` resource
with its own DNS name, decoupled from whichever device is currently
serving it.

**Chosen: keep `tailscale serve` (and everything it implies about the auth
model below), just advertise a named Service instead of the host's own
name — `tailscale serve --service=svc:whatsapp-curtain --bg 4756` in
place of `tailscale serve --bg 4756`.** Nothing about `network_mode: host`,
the loopback bind, or `src/web/tailscale-auth.ts`'s header-trust check
changes — this is still the same reverse-proxy mechanism the two entries
above already settled on and verified, just told to register under a
Service name rather than the device's. `compose.yml` and its
`ALLOWED_TAILSCALE_LOGIN` are unaffected by this change.

**The one hard requirement this adds: the host has to be a tagged device,
not a personal login.** Tailscale Services require a tag-based identity to
act as a Service host — confirmed in Tailscale's own documentation, not
something discovered by trial here. The operator's production host was
already tagged for unrelated reasons, so this wasn't a blocker in practice,
but it's a real prerequisite for anyone following this from a fresh
personal-login setup: tag the device (`tagOwners` + `tailscale up
--advertise-tags=tag:...`) before trying to advertise a Service from it.

**Verified live, same as the entry above it replaces — and it took a real
tailnet to find what the documentation alone didn't say.** `--service=
svc:<name>` and the `grants` shape were correct as written. Two things
weren't, both about the *admin console* side, which the CLI's own output
gives no hint of:

- **The Service has to be defined in the console before a host can
  advertise it, not after.** `tailscale serve --service=svc:whatsapp-curtain
  --bg 4756` run against an undefined Service reports "approval
  from an admin is required" and prints the eventual URL, but nothing
  shows up anywhere in the console to actually approve — not the Services
  page, not Access Controls. It's silently stuck. Defining the Service
  first (Services page → Define Service), *then* running the same `serve`
  command, is what actually produces a pending host under that Service
  ready to approve. This matches two open upstream reports of the same
  rough edge — [tailscale/tailscale#18821](https://github.com/tailscale/tailscale/issues/18821)
  (a service host's approval status not being picked up by the local
  daemon without a clear + re-advertise) and
  [#17692](https://github.com/tailscale/tailscale/issues/17692) (the
  console showing "needs configuration" with no indication of what) — this
  is evidently a real rough edge in a newer Tailscale feature, not
  something specific to this app's setup.
- **A defined Service's "Ports" field is the port *tailnet clients*
  connect to `svc:<name>` on — not the app's own port.** Entering `4756`
  (this app's port, the one `tailscale serve`'s target argument names)
  instead of `443` (what `tailscale serve --service=... --bg 4756`
  actually advertises externally — the `4756` there is only the local
  backend `tailscale serve` proxies *to*, never seen by a tailnet peer)
  is what produced a "needs configuration" warning on the approved host:
  the Service's declared port and what the host actually advertises
  didn't match. Fixing the Ports field to `443` resolved it immediately.

`Tailscale-User-Login` is set the same way on a Service-proxied request as
on a plain-hostname one — confirmed by the app loading correctly, header
check included, once the port mismatch above was fixed. The clear +
re-advertise workaround from #18821 (`tailscale serve clear svc:<name>`,
wait ~2s, re-run `serve --service=...`) wasn't actually needed once the
Service was defined before advertising — kept in the README as a fallback
for a host that advertised before the Service existed and is stuck, not
as a required step.

## Control page styling: three files, two of them unauthenticated

A first code-review pass on the control page kept it as one self-contained
`index.html` (inline `<style>`/`<script>`), reasoned about at the time as
the lighter option and a way to avoid an auth question — see this entry's
prior text in git history. A second pass (issue #32)
asked for real UI: a contact picker, per-contact tabs, a card component for
errors, and a genuine headline font — enough new surface that inlining
stopped being the more maintainable option, the exact trigger the original
entry called out for revisiting this.

**Chosen: split into `index.html` + `styles.css` + `app.js`, with the CSS
and JS files deliberately unauthenticated.** `GET /` and every `/api/*`
route still require both auth factors exactly as before — nothing about
the two-factor model changes for state or secrets. Only the static bytes of
`/styles.css` and `/app.js` move outside the gate, and that's safe for a
reason specific to what those files are: a `<link rel="stylesheet">` or
`<script src>` tag cannot attach the `X-Control-Token` header the way a
`fetch()` call can, so gating them would only break the page rather than
protect anything — neither file contains the control token or any other
secret (the token exists only at runtime, in the browser's
`localStorage`, populated by a small bootstrap script that stays inline
in `index.html` specifically so it can run synchronously before either
external file loads). `app.js` reads that token back out of
`localStorage` itself at request time, which is fine even though the
file's *source* is servable to anyone — an unauthenticated file only means
its code is public, not that it can read another visitor's stored token.

**Superseded**: there is no control token, bootstrap script, or
`localStorage` credential any more — see "Web control app: replacing the
header+token with LocalAPI WhoIs (issue #29 revisited)" above. The
reasoning above still explains why splitting unauthenticated CSS/JS out was
safe at the time; it just no longer describes what those files do today.

**Superseded**: the page originally self-hosted a headline serif font
(Source Serif 4, SIL OFL) embedded as a base64 `data:` URI directly inside
`styles.css`'s `@font-face` rule, to keep the auth exemption at exactly the
two routes above instead of adding a third for a font file. Dropped after
the contact-list redesign (see "Control panel: full contact list +
slide-in detail panel" above) in favor of a plain monospace font *stack*
(`ui-monospace`, `'Roboto Mono'`, platform fallbacks, `monospace`) with no
webfont file at all — every OS already ships a solid monospace font, so
there's nothing to fetch, license, or embed, and the auth-exemption
reasoning above no longer needs to account for a font file either way.

**`styles.css` is now a compiled Tailwind CSS build, not hand-written.**
Hand-rolled CSS (first a WhatsApp-green glass treatment, before that a
plain custom stylesheet) repeatedly fell short of a clean, minimal look
the user could point to a reference for ("shadcn", "Apple Liquid Glass").
Tailwind gets a real, well-tested neutral design scale (spacing, radius,
shadows, the zinc color palette) instead of guessing those values by hand
— but only as a *build-time* tool: `src/web/tailwind.src.css` (the
authored source, `@tailwind` directives + this page's custom classes,
mostly via `@apply`) compiles via `npm run build:css`
(`tailwindcss -i ... -o src/web/styles.css --minify`) to the exact same
`src/web/styles.css` this page has always served. **Deliberately not** the
Tailwind CDN/"Play" script (`<script src="https://cdn.tailwindcss.com">`)
— Tailwind's own docs call that build prototyping-only, and it would mean
an authenticated page that controls a real WhatsApp account executes
arbitrary third-party JS from a CDN on every load. The compiled approach
keeps the exact same posture as before: `styles.css` is still just a
static file with zero runtime dependencies, generated instead of
hand-written, committed to git same as always (no CI/build pipeline exists
to regenerate it on deploy, so a stale build would otherwise silently ship
old styles). `tailwind.config.js`'s `content` globs
(`src/web/index.html`, `src/web/app.ts`) only affect which utility classes
get generated — they don't change what actually loads in the browser.

**Palette: neutral black/white/gray (Tailwind's `zinc` scale), not
WhatsApp's green.** The redesign's first pass ("Control panel: full
contact list + slide-in detail panel" above) leaned on WhatsApp's own
teal-green as the accent, reasoning the app should look like what it
moderates. Superseded once the ask sharpened to a specific reference
(shadcn's own default neutral theme) — `--color-accent` is `zinc-900`
(near-black) in light mode, `zinc-50` (near-white) in dark mode, used for
the switch's checked state and interactive emphasis generally, rather than
a colored accent.

**`npm run dev` originally used Node's built-in `--watch`, not `nodemon` —
superseded by `nodemon` after `--watch-path` turned out not to scope
anything on this project's Node build.** The original reasoning: Node 20+
ships file-watching restart natively (`--watch`), so there's no reason to
add a dependency that exists purely to re-implement it, and `--watch-path`
should scope what's watched explicitly rather than the whole project. A
first bug under that design — passing `./index.ts` as its own extra
`--watch-path` entry broadened scope enough to pick up
`auth_info/creds.json` (rewritten on every WhatsApp reconnect),
restart-looping the connection — was fixed by dropping that redundant
entry, keeping only `--watch-path=./src`. That fix looked complete at the
time (`npm test` and manual use were both fine) and shipped for a while.

**It wasn't actually complete.** While chasing a live 502-under-normal-use
bug (see "Control page styling" below), later testing found `--watch-path`
doesn't reliably exclude anything at all on this Node build, regardless of
scope: with the value made absolute (`--watch-path="$(pwd)/src"`), the
server *still* restarted on a touched `web/dist/index.html`. Pushed
further — pointing `--watch-path` at a throwaway empty directory
completely unrelated to the project, with `auth_info/creds.json` still
being rewritten by a live WhatsApp reconnect in the background — the
server restarted on that creds.json write anyway, proving `--watch-path`
wasn't excluding *anything*; whatever Node was actually watching, it wasn't
scoped by this flag at all. Since a live connection rewrites
`auth_info/creds.json` on every reconnect, and a restart itself forces a
reconnect, this is a self-sustaining restart storm baked into the dev
server's normal idle state — not something that needs a file edit to
trigger — which lines up with a user report of "a lot of 502 failures...
when you update the status of an item... or hard reload" (a request that
lands mid-restart gets connection-refused from `tailscale serve`) and the
page sometimes not loading at all (a request landing in the dead window
between SIGTERM and the new process's `listen()` call). Whether this is a
genuine bug in this Node version or some undocumented interaction wasn't
investigated further, because it doesn't matter for the fix: **the
underlying flag can't be trusted to exclude anything here**, at any path
form.

**Fixed by switching to `nodemon`, whose own `--watch <path>` was verified
(same throwaway-directory-style test, plus a live reconnect running in the
background) to correctly restart only on a genuine `src/` change** — the
exact scoping the original decision wanted from `--watch-path` and didn't
get. `dev:server` is now `nodemon --watch src --exec "node
--env-file-if-exists=.env" index.ts`. The dependency-avoidance reasoning
from the original decision no longer applies: the built-in flag doesn't do
the one job it needed to do, so there's nothing left to avoid re-implementing.

`concurrently` runs `dev:server` alongside the frontend's own `--watch`
build (see below), and forwards Ctrl+C to both — the alternative (a bare
`&`-backgrounded shell job) doesn't reliably kill the backgrounded process
on interrupt.

**Superseded: the hand-rolled-then-Tailwind-compiled vanilla CSS/JS above
was replaced with a Vite + React frontend using real shadcn/ui
components.** The user had pointed at shadcn as a *style reference* for
several rounds (see "Palette" above); eventually the ask sharpened to
literally stop hand-building components/CSS and use shadcn's own component
library. shadcn/ui ships React components (Radix UI primitives underneath,
via its CLI's `npx shadcn add <component>`) — there's no vanilla-JS
distribution — so adopting it for real meant adding a frontend framework
and build step, not just a new CSS file. Given that scope jump, the user
was asked (and chose) a full React migration over a "shadcn look without
React" alternative that would have hand-copied shadcn's CSS recipes into
plain classes.

**Chosen: a separate `web/` directory, its own `package.json`/`node_modules`,
scaffolded via `npm create vite@latest` (React template) + `npx shadcn@latest
init` (Nova preset, Radix base, neutral/zinc-equivalent OKLCH palette —
achromatic black/white/gray, matching the palette decision above almost by
coincidence since Nova's default *is* a neutral theme).** Kept as a second
`package.json` rather than folding React/Vite/shadcn's deps into the root
one: the root project is a Node ESM backend with its own dependency set
(Baileys, pino, better-sqlite-equivalent, …) and its own test runner: mixing
in a frontend toolchain's much larger, faster-moving dependency tree (React,
Vite, Radix, Tailwind v4) would make both harder to reason about, and
`npm create vite`/shadcn's CLI both assume they own the `package.json` in
their working directory rather than merging into an existing one. Root
`package.json` gained thin orchestration scripts instead
(`build:web`/`watch:web` → `npm run --prefix web build`/`watch`).

**Reconsidered during review, not changed: an npm workspace would get the
same dependency-tree isolation with fewer seams.** Two independent
lockfiles, the `npm run --prefix web` indirection in every root script, and
`pretest` needing a full frontend build before backend unit tests can run
at all are all real friction this two-`package.json` split pays for, and a
single-root-lockfile npm workspace keeps the two dependency trees just as
separate without any of it. Left as-is for now rather than restructured
mid-review — the coming TypeScript migration will touch this same tooling
boundary anyway (tsconfig project references, a shared build step), so
it's a more natural point to revisit than a standalone change today.

**Tailwind v4, not v3.** shadcn's current CLI scaffolds Tailwind v4 by
default (`@tailwindcss/vite`, CSS-first config via `@theme`/`@import
"tailwindcss"` — no more `tailwind.config.js` content globs), and fighting
that default back down to v3 for consistency with the now-deleted
`tailwind.src.css` would have meant manually maintaining compatibility
shims shadcn's own components don't expect. `web/src/index.css`'s
`@theme`/`:root`/`.dark` blocks (generated by `shadcn init`, not
hand-written) are the direct replacement for the old hand-authored
`--color-*` custom properties.

**Vite build output is served, not Vite's own dev server.** The obvious
"real" dev setup would run `vite`'s dev server (HMR) with `/api/*` proxied
to the Node backend. Rejected: this app's entire auth model
(`docs/decisions.md`'s "Web control app: Tailscale identity headers")
depends on `tailscale serve` being the *only* path to the backend, and on
every request — including `GET /` — carrying a `Tailscale-User-Login`
header that only that proxy hop sets. A second, separate origin (Vite's own
dev server) would either need its own `tailscale serve` mapping (doubling
the trusted-proxy surface for zero production benefit) or bypass the proxy
entirely during dev, testing an auth path that doesn't match production.
Instead, `web/` is only ever *built* (`vite build`, optionally `--watch`)
into `web/dist/`, and `control-server.js` serves that directory exactly
like it served the old hand-written `index.html`/`styles.css`/`app.js` —
one origin, one auth model, in dev and production alike. The cost is no
HMR (a full rebuild + a plain browser reload per change instead — not a
*server* restart; see the next entry for why it was briefly wired up to
restart the server too, and why that turned out to be a bug rather than a
feature), acceptable for a personal single-user tool.

**`control-server.js` serves `web/dist/` per-request, not from a cache read
once at startup — and the backend no longer restarts on a frontend
rebuild at all.** The first version of this change kept the old two-file
eager-`readFileSync`-at-startup pattern, generalized to `readdirSync` over
`web/dist/assets/` (Vite content-hashes every output filename, so a fixed
`STATIC_ASSETS` map doesn't work any more), and added `web/dist/` to
`dev:server`'s `--watch-path` so a frontend rebuild would restart the
server and pick up the new hashes. **This was a real bug, not a
simplification**: `vite build --watch`'s incremental rebuild isn't atomic
— it can briefly leave `web/dist/assets/` with the old files deleted and
the new ones not yet written — and `node --watch` restarting mid-window
hit that exact half-written state, crashing on the eager `readdirSync`
inside the process's own module-load (uncaught, since it ran before the
request handler's try/catch existed), which then sat crashed until the
*next* file change nudged `--watch` into trying again (matching a user
report of intermittent 502s on routine actions and the page sometimes
"just not loading" until an unrelated edit). Restarting the whole backend
— including the live WhatsApp/Baileys connection — over a frontend CSS
tweak was also just needless churn even when it didn't race.

**Fixed** by decoupling the two entirely: `web/dist/` was dropped from
`--watch-path` (only `src/` changes restart the backend now), and
`serveDistFile()` resolves and reads each requested file from disk on
every request instead of caching anything at import time — a `GET /` or
`GET /assets/*` always reflects whatever's currently on disk, so a frontend
rebuild just takes effect on the next reload, no backend restart involved,
and there's no startup-time crash mode left (a missing/mid-rewrite file
just 404s or 500s that one request instead of taking down the process).
The read-per-request cost is a handful of small local files on a
loopback-only personal tool — not worth trading correctness for. Path
traversal (`/assets/../../..`) is stopped by resolving the path and
checking it still starts with `DIST_DIR`. `favicon.svg` (Vite's `public/`
output, served from `web/dist/` directly rather than `web/dist/assets/`)
goes through the same function for the same reason the JS/CSS bundle is
unauthenticated: no secret, and a `<link rel="icon">` can't attach the
token header either.

**Body text now uses a self-hosted variable font
(`@fontsource-variable/geist`, shadcn's Nova preset default) instead of the
system sans stack; headlines still use a system monospace stack, not a
webfont.** Only `--font-sans` was repointed at `'Geist Variable'` by
`shadcn init` — `--font-mono` (what `<h1>` uses via `font-mono`) was left
alone, so the "no webfont for the headline" decision above (originally
about the dropped serif font) still holds for `<h1>` specifically. Geist
itself is self-hosted, not a remote Google Fonts `<link>`, consistent with
that same reasoning: a control page for a real WhatsApp account shouldn't
make an unauthenticated third-party network request just to render text,
and `@fontsource`'s package ships the `.woff2` files straight into the Vite
build (see the previous paragraph), so there's no per-load dependency on
Google's CDN either way.

## Warning messages are generated, not a fixed string

The reply sent alongside a delete was originally a single hardcoded
`WARNING_MESSAGE` string, sent verbatim for every flagged message regardless
of what it actually said or how many strikes the contact already had. Two
problems with that: it can't reference the actual violation (reads as a
canned auto-reply, not a real consequence), and it says nothing about *why*
the message disappeared or that a system — not the account owner — is
watching and will act again.

**Chosen: generate the warning text per violation via the same local Ollama
model the classifier already uses** (`src/classifier/warning-message.ts`,
`generateWarningMessage`), given the classification's `category`/`reason`
and the contact's current strike count, and explicitly instructed to (1) name
the actual behavior to stop, (2) state plainly that this is an automated
moderation system, not the account owner personally, and (3) say that
continuing gets the contact blocked. **Transparency was a deliberate
requirement, not an oversight to fix later**: the contact is always told a
system is enforcing this, never left to think they're arguing with a person
who just isn't replying.

**Same fail-open contract as `classifyMessage`, deliberately not "fail open
= skip the warning."** An unreachable Ollama, a timeout, or an empty/
malformed response returns `{ ok: false }`, and `moderation-pipeline.ts`
falls back to the original static `WARNING_MESSAGE` env var (renamed
`FALLBACK_WARNING_MESSAGE` internally, same env var name for deployments
already setting it) rather than sending nothing. The message was already
deleted by this point — leaving the contact with no explanation at all is a
worse failure mode than a generic one, so the fallback path exists
specifically to avoid that, not as an afterthought.

**Sanitized before sending, not trusted verbatim.** A small local model asked
for "a short message" still sometimes wraps it in quotes, adds a preamble, or
rambles past a couple of sentences — `sanitize()` strips wrapping quotes,
collapses whitespace/newlines to a single line, and hard-truncates to
`WARNING_MAX_LENGTH` (default 320 chars) with a trailing ellipsis. This is a
safety ceiling on what actually reaches a real person's phone, not a target
length the prompt is expected to hit exactly.

**Configurable independently of the classifier's model**, via `WARNING_MODEL`
(falls back to `OLLAMA_MODEL` if unset; both share `OLLAMA_HOST`) and its own
`WARNING_TIMEOUT_MS`/`WARNING_TEMPERATURE`/`WARNING_MAX_LENGTH` —
classification and generation are different tasks (structured JSON verdict
vs. free-text phrasing) and may end up wanting different models even though
they share a default today.

## Activity panel: stats + a cross-contact message explorer

The control app previously had no way to see moderation activity except by
opening SQLite directly — no counts, no way to browse what had actually been
flagged/deleted/warned-about, per-contact or across the whole roster. Added
a "Moderation activity" sheet (`web/src/components/ActivityPanel.tsx`),
reachable from a header button (global) or a contact's new "Message
history" row (pre-filtered to that contact) — backed by two new read-only
endpoints on `src/web/control-server.ts`: `GET /api/stats` and
`GET /api/audit-log`.

**`getAuditLogPage` (src/store/audit-log.ts) is a new, separate query from
`getAuditLog`**, not a generalization of it: `getAuditLog(contactId, limit)`
is the pipeline's own history-seeding read (always one contact, always
newest-`created_at`-first, no filters) and stays exactly as it was: changing
its contract to support the explorer's filters/cursor would touch a
classifier-history code path for a feature that has nothing to do with it.
`getAuditLogPage` cursors on `id`, not `created_at` — `id` is monotonic with
insertion order and never ties the way two rows in the same millisecond
can, which matters once "load more" is a real button a person clicks
repeatedly rather than a one-shot fixed limit.

**Stats are a single all-time, all-contact aggregate** (`getAuditLogStats`),
not scoped by whatever contact the explorer happens to be filtered to —
opening the panel for one contact still shows the whole roster's numbers at
the top, with only the table below scoped to that contact. Splitting stats
into "global" vs "per-contact" views was considered and dropped: the
roster is small (one operator, a handful of monitored contacts), so a
second stats mode would be more UI than the data justifies.

**The API maps every snake_case DB column to camelCase**
(`auditLogEntry()` in control-server.ts), matching every other endpoint's
existing convention (`escalationEnabled`, `strikeCount`, etc.) — the
frontend never sees `classification_ok` or `contact_id`.

**`auditLog`/`blocks` are injected dependencies on `createControlServer`,
not direct store imports**, matching how `monitoredContacts`/
`contactDirectory`/`manualOverride` already work — `control-server.test.ts`
exercises the new routes against in-memory fakes, never a real SQLite file,
consistent with every other route in that suite.

**The sheet is remounted on every open via a `key` that increments each
time**, not just toggled open/closed — the same pattern
`ContactDetailPanel` already uses (`key={selectedContact?.id}`) to reset
local state on a new selection without a dedicated reset effect. This
matters here specifically because opening the same contact's history twice
in a row needs to reset scroll position and re-fetch, not just re-show
stale state; a plain `open`/`initialContactId` prop pair without the key
would need extra effects to detect "same contact, opened again" and those
effects are exactly the kind of subtle state-sync bug the key trick avoids
by construction.

**A real bug caught by browser-testing the built app, not by unit tests:
rapid filter changes could let an older request's response overwrite a
newer one.** `useActivityData` fires a fetch on every `contactId`/`action`
change (search is debounced, see below) — nothing stopped an in-flight
request from an earlier filter combination from resolving after a later
one and clobbering its result. Fixed with a monotonic request counter
(`requestSeq` in `web/src/lib/useActivityData.ts`): every fetch-initiating
call bumps it and captures its own value, and a response is only applied if
that value still matches when it resolves. `search` itself is debounced
(300ms) before it's applied to a fetch at all, purely so fast typing doesn't
fire a request per keystroke — orthogonal to the ordering bug above, which
the counter guards regardless of debouncing.

**Another real bug, also only visible by actually rendering the built
app at a real (short) viewport height, not by reading the JSX: a nested
`flex-1 min-h-0 overflow-y-auto` region inside another `flex-1 min-h-0
overflow-y-auto` region does not give the inner region its own scrollbar
the way it looks like it should.** The original layout gave both the
sheet's outer content wrapper and the message table's own container this
pairing, intending "the table scrols internally when there's room, and the
outer wrapper is a fallback scroll for very short viewports." In practice,
`min-h-0` on the inner flex item just lets flexbox shrink it to satisfy the
outer's height before ever triggering the outer's own overflow — on a
mobile-height viewport this crushed the table down to a sliver (measured at
79px tall) instead of either region ever scrolling correctly. Fixed by
removing the inner region's `flex-1`/`min-h-0`/`overflow-y-auto` entirely:
there is exactly one scroll region now (the sheet's outer content wrapper),
holding stats, filters, and the full table together — the table's own
horizontal scroll (from shadcn's `Table` component's built-in
`overflow-x-auto` wrapper) is unaffected and still handles narrow
viewports for the 4-column row content. A `sticky` table header was tried
and dropped for the same reason: `Table`'s wrapper div sets
`overflow-x-auto`, which per the CSS overflow spec also computes
`overflow-y` to `auto` (a non-`visible` value on one axis forces the other
off `visible` too) — that wrapper becomes the nearest containing block for
`position: sticky`, and since that wrapper itself never scrolls (the real
scrolling happens on its ancestor), the header would never actually stick.
Kept simple rather than fighting the framework: no sticky header, one clear
scroll region.

**Category labels are formatted for display only** (`formatCategory` in
`web/src/lib/activity.ts` swaps `_` for a space, e.g. `unwanted_contact` ->
`unwanted contact`) — the classifier's raw snake_case category strings are
never sent back to the API or altered in the database, only reformatted at
render time in `StatsCards`/`MessageExplorer`.

## Activity panel design pass, caught by an independent vision review

After the panel above shipped, a second design review (an Opus-model agent
given the built app in a browser, not the source) was run deliberately —
the person asked for a vision-capable model on this because layout/contrast
problems are exactly the kind of thing that reads fine in JSX but not on
screen. It found several real problems, distinct from the two functional
bugs recorded above:

**Two more real bugs**, not just taste calls:
- **The mobile Activity sheet was back to 75% width.** `SheetContent`'s
  `data-[side=right]:w-3/4` beat a plain `w-full` on specificity, the same
  class of bug the `sm:max-w-2xl!` fix above already worked around for the
  max-width — missed here because `w-full` looked unrelated to that fix.
  Fixed by making it `w-full!` too.
- **The sheet title went stale.** It read the contact name from the
  `initialContactId` prop (fixed at mount, by the remount-key design), so
  switching the contact *filter* to "All contacts" left the title still
  saying "Activity — Bob Chen". Fixed by dropping the per-contact title
  entirely — the filter row already shows what's selected, and the stats
  above it are explicitly whole-roster regardless of the table's filter
  (see the "single all-time, all-contact aggregate" note above), so a
  per-contact title was implying a scope the panel never actually had.

**Color was carrying the wrong meaning.** Red (`destructive`) had been used
for "Currently blocked", "Flagged & deleted", and the category bars — all
three are the system working exactly as designed, not failures. Meanwhile
"Classifier error" (an actual failure) rendered as a neutral outline badge.
Re-scoped red to the two states that are genuinely something going wrong
(`classifier_error`, `action_failed`); "Deleted" is now the `default`
(solid, high-emphasis but not alarm-colored) badge variant, since it's
often the single most important row and deserves visual weight without
implying an error; category bars use `bg-foreground/60`, not destructive.

**A table-auto-layout gotcha, only visible once mobile actually had only
two columns to show.** Hiding `When`/`Contact` below `sm` (to fix the
sheet-width bug above from also fixing the *content*) didn't fix the
underlying squeeze: the browser's default table layout sizes columns by
content's preferred width, and a `max-w-xs` on a cell is only a hint that
loses to a long unwrapped badge label (`"Classifier error"`) — the table's
`scrollWidth` still exceeded its container, so the fix for the crushed
mobile table upstream had just been replaced by a *different* mobile table
that still needed horizontal scroll to read a message. Fixed with
`table-fixed` plus an explicit width on every column but `Message`, which
makes the header row (not content) the sole source of truth for column
widths — confirmed by checking the table container's `scrollWidth` equals
its `clientWidth` after the fix, not just eyeballing a screenshot.

**Direction icons were redundant, not just unlabeled.** The "From" column
paired a contact name with an arrow icon to show whether a row was received
from the contact or sent by the system — but `direction` is fully
determined by `action` already (only `warning_sent` is ever `'me'`;
everything else is `'them'`), and the `ActionBadge` column already carries
that distinction. Dropped the icons and the column rename to "Contact"
removes the redundant signal rather than just relabeling it.

**Not changed, despite being flagged:** hiding the Paused/Escalation card
for an unmonitored contact, and replacing the roster row's Ban-icon toggle
with a `Switch`. Both would reverse an explicit, previously-litigated
decision (see "Control panel: full contact list + slide-in detail panel"
above: "Panel controls are always rendered, never hidden... An empty-
looking panel read as broken") rather than fix a regression this round of
work introduced — revisit deliberately if it comes up again, not as a
side effect of an unrelated review.

## Auto dark mode, no in-app toggle

`shadcn init` had already generated a full `.dark` OKLCH palette in
`web/src/index.css` (Nova preset default), but nothing ever added the
`dark` class anything reads — dark mode was unreachable dead CSS. Fixed
with `web/src/lib/theme.ts`'s `initSystemTheme()`, called once from
`main.tsx` before the first render: reads
`matchMedia('(prefers-color-scheme: dark)')` once at startup and again on
every change, toggling the `dark` class on `<html>`. No settings toggle in
the UI — this is a personal, single-operator tool, and following the
OS/browser preference (live, if it changes mid-session) covers the actual
need without adding a persisted preference or a settings surface to hold
one.

## `auth_info/` is a credential

The `auth_info/` folder holds Signal protocol session keys equivalent to
full account access on the linked WhatsApp account. Treat it exactly like a
credential: gitignored (never commit it, even by accident), and encrypt at
rest on the host if practical.

## Contact-panel choreography, resizable panels, and the overview KPI row

**Motion, not more hand-written CSS transitions.** The contact-detail
panel's open/close sequence needed two strictly ordered stages (move+resize
the list pane, *then* fade the detail panel in at a fixed position — and
the reverse on close), which the previous hand-tuned CSS
`transition:`-with-a-guessed-delay (see "Control panel: full contact list +
slide-in detail panel" above) could only approximate: the delay was a
fixed guess at how long the width transition would take, not a real
"wait until it's actually done." Replaced with
[Motion](https://motion.dev) (`motion/react`), whose `animate` +
`onAnimationComplete` let the fade-in stage start only once the move stage
has *actually* finished, via a small `'closed' | 'opening' | 'open' |
'closing'` state machine in `App.tsx`. `@formkit/auto-animate` stays for
the contact list's reorder animation (`ContactList.tsx`) — different
problem (list diffing vs. orchestrated multi-stage layout), no reason to
replace it.

**The list pane now actually resizes, not just re-centers.** Previously,
opening a contact only changed the list pane's `margin-left` (25% → 0%);
its width stayed a constant 50% the whole time, so "browsing" was really
"the same 50%-wide pane, shifted to look centered" — no `width` ever
changed. The spec's two-stage choreography calls for the pane to move
*and* resize at once, so browsing width is now 60% (with a 20% margin
either side, keeping it visually centered) and narrows to 50% flush-left
once a contact opens — a genuine, if modest, resize alongside the move,
not just a relabeling of the old margin trick.

**`prefers-reduced-motion` bypasses the staged phases entirely**, not just
zeroes the transition duration — `App.tsx`'s phase-sync effect jumps
straight to the final `'open'`/`'closed'` state when
`useReducedMotion()` is true, so there's no dependency on an
`onAnimationComplete` firing (or not) for a zero-duration animation to
know when it's "done." The mid-transition panel (partially resized,
still invisible) is also `inert` + `aria-hidden` until the phase is fully
`'open'` — previously neither the CSS-transition version nor its
`lg:opacity-0`/`lg:w-0` closed state ever excluded the panel from the tab
order, so a keyboard user could already tab into off-screen/invisible
detail content; worth fixing now that "partially open but invisible" is a
real, longer-lived intermediate state rather than an instant CSS jump.

**Resizable panels are pixel widths in `sessionStorage`, not a
split-pane library.** Considered `react-resizable-panels`, but every
"panel" here is a single overlay with one resizable edge (a `Sheet` or the
fixed-position contact-detail pane), not a multi-pane split layout — a
generic split-pane library would bring a whole layout model this app
doesn't have. Built `useResizableWidth` (`web/src/lib/`) instead: a
small hook exposing a controlled pixel width, an ARIA `role="separator"`
handle (pointer drag + arrow-key/Home/End keyboard resize + double-click
reset), and `sessionStorage` persistence keyed per panel id, clamped to
the current viewport on load and on resize. `ResizeHandle`
(`web/src/components/`) is the shared visual/`aria-*` wrapper; each of the
four panels (contact-detail, Activity, Policy, Settings) gets its own
storage key so resizing one never affects another. Below `sm` (640px),
sheets skip resizing entirely and stay the existing full-width mobile
overlay — there's no slack to resize into at that width.

The contact-detail panel is a special case: during the open/close
choreography its width is Motion-driven (a percentage, synced with the
list pane); the resize handle only takes over once the panel is fully
`'open'`, switching the animated `width` to the hook's controlled pixel
value. The hook's `defaultWidth` is seeded from half the *current*
viewport width at mount (clamped to its min/max) specifically so that
handoff from "50%-of-viewport" to "a fixed pixel width" doesn't visibly
jump.

## A compact overview KPI row on the main contact view

Added `OverviewStats` (`web/src/components/`, backed by a standalone
`useOverviewStats` hook in `web/src/lib/useStats.ts`), showing Monitored /
Blocked / Deleted / Errors between the header and the contact search
field. Deliberately a separate hook from `useActivityData`'s stats
fetch rather than a shared one: this row needs to fetch and live-update
(via the same `/api/events` `audit-log` SSE trigger) whether or not the
Activity panel is even mounted, and `useActivityData` is remounted via a
`key` every time the Activity panel opens (by design, so filters reset) —
tying the always-visible overview row to that lifecycle would mean
refetching stats it already has every time the operator opens Activity.
The small duplication (both hooks fetch `/api/stats` the same way) is
cheaper than the coupling.

## Dropping `.env`, `config/policy.md`, and first-boot file imports

Every prior revision of the Debian install flow (`scripts/setup.sh`,
`.env.example`, `config/policy.example.md`) existed to solve one problem: a
bind-mounted `auth_info/`/`data/` gets created by Docker owned by root, which
the container's unprivileged UID 1000 can't write to, and the operator has
to set at least `WEB_CONTROL_PORT` + `ALLOWED_TAILSCALE_LOGIN` (env vars)
and a real `config/policy.md` (a file) before the app does anything useful.
That grew into a guided script, a preflight checklist, and several hundred
lines of README to walk a stranger through it — the opposite of "clone and
run."

Two changes remove the need for almost all of it:

- **`docker-entrypoint.sh` fixes ownership itself.** The image now starts as
  root, `chown -R`s the two bind-mounted directories to `node`, then
  `su-exec`s down to run the app unprivileged. This was always fixable in
  the image; routing it through a host-side `sudo chown` in `setup.sh` was
  solving a container problem on the host, for no reason beyond that being
  the first shape the fix took.
- **Every configurable value now has a working hardcoded default**,
  including the moderation policy itself (`DEFAULT_POLICY_TEXT` in
  `src/classifier/policy.ts` — an explicit "flag nothing until this is
  replaced" instruction, not a guessed real policy) and whether the control
  app requires a Tailscale identity at all (`ALLOWED_TAILSCALE_LOGIN` is now
  optional — see "Web control app: back to trusting the header" above for
  the auth model this extends). Nothing is read from a file on first boot
  any more, so there is nothing to import, migrate, or lose track of across
  an upgrade.

What's left is one file: `compose.yml`, copied into an empty folder,
mounting only `auth_info/` and `data/` — no repo clone, no `.env`, no
`config/`. `scripts/setup.sh` and `scripts/preflight.sh` are gone entirely;
the chown dance and the "is `ALLOWED_TAILSCALE_LOGIN` set" crash-loop check
they existed for are no longer things an operator can get wrong. `data/`
(SQLite) is now the only place operator-entered state lives outside the
image, which already had to be backed up for the audit log and settings —
the moderation policy just joined it.

## Real WhatsApp profile photos: lazy, bounded, proxied

Picks up the photo feature "Control panel: full contact list + slide-in
detail panel" above deliberately deferred. The avatar isolation it set up
held: the frontend change is one `AvatarImage` inside `ContactAvatar.tsx`,
plus an optional `photoUrl` on `Contact`. Radix's `Avatar` only swaps the
image in once it has actually loaded, so any 404 or broken image leaves
the initials in place without extra handling.

**Lookups are lazy, on a request for that contact's photo — never eager on
connect.** `GET /api/contacts` does no WhatsApp I/O. It only adds each
contact's `photoUrl`: a same-origin path, `/api/contacts/:id/photo?v=<fetchedAt>`,
or `null` once a fresh lookup has confirmed there's no photo, so the
frontend skips asking. `GET /api/contacts/:id/photo` is what triggers
`profilePictureUrl(jid, 'preview')` (`src/whatsapp/profile-photos.ts`). An
eager sweep over a 200+ contact list on every connect would put a burst of
IQ queries on the linked-device socket for photos nobody may ever look at,
the same kind of unusual traffic "The block/unblock cycle is itself a ban
signal" is wary of.

**Every lookup, whatever triggered it, goes through one process-wide
concurrency limiter capped at 3** (`PHOTO_LOOKUP_CONCURRENCY`, a small
hand-rolled FIFO queue in `src/whatsapp/concurrency-limiter.ts`; a
dependency wasn't worth it for ~20 lines). Concurrent requests for the same
contact share one in-flight lookup. CDN downloads get their own limiter
(4): they don't touch the socket, but they still shouldn't fan out to one
request per contact at once. The trade-off is first-load latency: the
avatars of a never-seen list fill in gradually, not all at once. That's
acceptable because the result is cached.

**The cache is two columns on `contacts`, `photo_url` and
`photo_fetched_at`, added with the same one-off `pragma_table_info` +
`ALTER TABLE` pattern as `last_message_at`/`lid`.** The contacts table is
real user data, so a schema change can't recreate it. Results, including
"no photo", stay fresh for 24h (`PHOTO_REFRESH_MS`). That mostly bounds how
stale a signed CDN URL can get, because an actual photo change arrives
sooner: Baileys turns WhatsApp's `picture` notification into a
`contacts.update` with `imgUrl: 'changed' | 'removed'`, and the directory
clears that contact's `photo_fetched_at` on it. A CDN URL that expires
early anyway (403/404/410 on download) triggers exactly one forced
re-lookup, never a loop.

**It fails open, like the classifier.** A missing photo isn't an error:
`undefined`, or Baileys' `item-not-found`/`not-authorized` IQ errors
(thrown as a `Boom` with the code in `.data`). It's cached as "no photo".
A real failure is returned as `{ ok: false }` and never thrown: a
disconnected socket, a timeout (15s, well under Baileys' 60s default, so a
stalled query can't pin a limiter slot), or a CDN error. It's logged via
`pino`, left uncached, and backed off for 15 minutes so a flaky contact
doesn't re-query WhatsApp on every page load. The route answers a failure
with the same plain 404 as "no photo". Either way the frontend's only move
is falling back to initials, and a 5xx would just add console noise.

**The route is a least-privilege proxy.** It gets the same auth as every
other `/api/*` route, not the static-asset exceptions: the
`verifyTailscaleIdentity` check when `allowedLogin` is set, none in the
open-access mode described in "Dropping `.env`, `config/policy.md`, and
first-boot file imports" above. The server fetches the image bytes itself and
returns only those: the signed CDN URL and WhatsApp's response headers
never reach the browser. Before fetching, it checks that the URL is https
on `*.whatsapp.net` and sets `redirect: 'error'`. The URL comes from
WhatsApp, but this server fetches it with its own network access (next to
a loopback-only Ollama), so it isn't trusted as an arbitrary URL. The
response must be JPEG/PNG/WebP (never SVG, which could carry script once
re-served from this app's own origin) and at most 1 MiB, and it goes
out with `nosniff` and `Cache-Control: private, max-age=3600`. It only looks
up individual JIDs already in the contact directory, so it can't be used
to probe photos for arbitrary numbers.

## Moving off hand-written SQL: Drizzle ORM over the `sqlite-proxy` driver

**Options compared**, against this project's actual constraints — Node 24
ESM, the built-in synchronous `node:sqlite` connection (`src/store/db.ts`),
the Alpine-based Docker image, and the existing `node:test` suite:

- **Prisma** — needs its own generated client and a Rust query-engine
  binary (or the newer "driver adapters" mode, which still wants a
  supported driver — `node:sqlite` isn't one). Heaviest option, and the
  query-engine binary is exactly the kind of "unplanned... fragile"
  addition to the Docker image this comparison was told to avoid. Ruled
  out.
- **TypeORM** — decorator-based, assumes `experimentalDecorators`/
  `reflect-metadata`, and its SQLite driver support centers on
  `better-sqlite3`/`sqlite3`, not `node:sqlite`. Heavier runtime footprint
  and a worse fit for this codebase's plain-function, no-class style (see
  every `src/store/*.ts` module). Ruled out.
- **Kysely** — a typed SQL query *builder*, not a schema/migration system;
  it would satisfy "reads and writes through the ORM" but not "schema
  declarations... and migrations," which the spec asked for explicitly.
  Would still need the same custom `node:sqlite` adapter work as Drizzle
  below, for less of the ask. Ruled out in favor of Drizzle, which covers
  strictly more of the requirement for comparable adapter effort.
- **Drizzle ORM** — schema-first, generates plain SQL (auditable,
  `EXPLAIN`-able, nothing hidden behind a query-engine process), a
  migration generator (`drizzle-kit`) that produces plain `.sql` files
  rather than an opaque binary format, and its query builder already
  matches this codebase's existing style of writing close-to-SQL,
  explicit queries rather than hiding joins/relations behind magic.
  Chosen.

**The `node:sqlite` gap, and how it's closed.** As of the version pinned
here (`drizzle-orm@0.45.3`, `drizzle-kit@0.31.11` — the latest *stable*
releases; a `node-sqlite`-tagged 1.0 beta/rc line exists upstream with a
native driver in progress, but depending on a pre-1.0 release for this
project's database layer isn't a call to make before it's stable), Drizzle
ships no dedicated `node:sqlite` driver. It does ship
`drizzle-orm/sqlite-proxy`: a driver mode built for exactly this situation
(any SQLite-compatible backend Drizzle doesn't have a first-party
adapter for) — you hand it one async callback that executes a SQL string
against your own connection and returns the rows; the query
builder/schema/migrator all sit on top of it unchanged. `src/store/db.ts`
implements that callback as a thin, synchronous wrapper around
`DatabaseSync.prepare(sql).run/all(...params)` — no new runtime dependency
(`node:sqlite` stays the only thing that ever touches the file), no native
build step, verified working end to end (insert/select/update through the
query builder, `drizzle-kit generate` producing plain SQL DDL) before
committing to it.

**Adopting migrations on top of an already-deployed schema.** This
project's stance has been "no migrations, pre-release" with one narrow,
explicit exception for contact/roster data (see "State & audit log via
SQLite" above and `migrateContactsTable`/`migrateMonitoredContactsTable`)
— real user data, only regainable by re-linking WhatsApp. Adopting
`drizzle-kit`'s migration journal can't assume every database it meets is
fresh: an existing deployment already has every column the runtime
migrations added. The baseline migration (`drizzle/0000_*.sql`,
generated once from a schema that already includes `last_message_at`,
`lid`, `context`, `photo_url`, and `photo_fetched_at` as first-class
columns, not runtime-added ones) is never blindly executed on startup.
`src/store/db.ts` checks whether Drizzle's own bookkeeping table
(`__drizzle_migrations`) exists yet; if it doesn't *and* `settings` (or
any pre-existing table) already does, this is an existing deployment —
the baseline is recorded as already-applied (its hash inserted into
`__drizzle_migrations` without running its SQL) before the normal
migrator runs, so it only executes migrations added *after* the baseline.
A genuinely fresh database has no tables at all, so the baseline runs
normally and creates everything. Both paths converge on the same migrator
call — there's no separate "first run" code path to keep in sync, just
one row seeded conditionally beforehand.

**Implementation deviations from the plan above.** Two parts of the
plan changed once the code was actually written; the rest (Drizzle
0.45.3/drizzle-kit 0.31.11 pinned exactly, `node:sqlite` as the only
thing touching the file, no native dependency, a checked-in `drizzle-kit`
baseline adopted rather than blindly executed) stands as written.

- *A synchronous session instead of `sqlite-proxy`.* The proxy driver is
  async end to end: its session, every query builder call and its
  migrator all return Promises, because they `await` the callback even
  when it does synchronous work. Every store function (`getStrikeCount`,
  `isMonitored`, `recordStrike`, the contact directory, …) is synchronous
  and is called synchronously from the pipeline, the control server and
  Baileys event handlers. Adopting the proxy would have turned every one
  of those signatures async and rippled through each caller and test, for
  no benefit, since `DatabaseSync` never blocks on I/O the way a network
  database would. Instead, `src/store/node-sqlite-driver.ts` builds a
  sync-mode `BaseSQLiteDatabase` on Drizzle's own `BetterSQLiteSession`
  (imported from `drizzle-orm/better-sqlite3/session`, which, unlike that
  driver's entry point, never loads the native `better-sqlite3` package)
  and hands it a ~40-line adapter that gives `DatabaseSync` the
  `prepare()/run/all/get/raw()` and `transaction()` shape that session
  expects. Positional (`raw()`) rows use `StatementSync#setReturnArrays`
  rather than the proof of concept's `columns()` remapping, which silently
  merged same-named columns (a join's two `id`s). Migrations run through
  `SQLiteSyncDialect.migrate`, the same code path the better-sqlite3
  migrator uses, inside a real `BEGIN`/`COMMIT`. `src/store/db.ts`
  exports `getOrm()` for store modules and keeps `getDb()` returning the
  raw connection for lifecycle and tests only.
- *Adopting a pre-ORM database checks more than whether a table exists.*
  Every pre-ORM release ran `CREATE TABLE/INDEX IF NOT EXISTS` plus the
  guarded `ALTER TABLE`s on every startup. A database last opened by an
  older release can therefore be missing whole tables (`settings`,
  `monitored_contacts`, `contacts`), indexes (`blocks_expiry_idx`,
  `audit_log_contact_cursor_idx`) and runtime-added columns
  (`last_message_at`, `lid`, `photo_url`, `photo_fetched_at`, `context`).
  Recording the baseline as applied on "some table exists" alone would
  have left those permanently missing. `resolveMigrationBaseline`
  (`src/store/migration-baseline.ts`) instead does all of the following
  inside one `BEGIN IMMEDIATE` transaction:
  1. replays the baseline's own `CREATE` statement for any missing table
     or index;
  2. re-runs the historical `ALTER TABLE ADD COLUMN` bridge for any
     missing runtime-added column;
  3. verifies every table, column (type, primary key, and `NOT NULL` for
     non-key columns) and index against `drizzle/meta/0000_snapshot.json`.
     The check uses the frozen baseline snapshot rather than the live
     `schema.ts`, so a database skipping straight to a later release still
     verifies against the schema its baseline row claims;
  4. only then seeds `__drizzle_migrations`.

  If verification fails, it throws, rolls back and refuses to start
  rather than seed a baseline that doesn't describe the file. The seeded
  `created_at` is the baseline's journal timestamp, not the adoption
  time, matching what the migrator writes itself. A wall-clock value
  would make the migrator skip every later migration generated before
  that moment. The adoption key is "`__drizzle_migrations` has a row",
  not "the table exists".
- *One accepted schema difference.* `drizzle-kit` always emits
  `PRIMARY KEY NOT NULL`. Fresh databases therefore reject a NULL
  `contact_id`/`key` on the four text-keyed tables, while adopted
  pre-ORM tables keep SQLite's legacy nullable text primary keys. No code
  path ever writes a NULL key, and a future migration that rebuilds one
  of those tables converges them.

## Nuisance call detection

Repeated unanswered WhatsApp calls from a contact are handled the same
way as repeated bad messages — reject/warn, escalate to a block — but
deliberately as an independent path, not folded into the existing
message-strike machinery.

- *A separate counter, a separate table.* `call_strikes`
  (`src/store/call-strikes.ts`) tracks two numbers per contact:
  `unanswered_count` (how many calls in a row went unanswered) and
  `strike_count` (how many of those crossed the nuisance threshold and
  got rejected/warned). Sharing `strikes`/`STRIKE_THRESHOLD` with
  messages would conflate two different violations under one number a
  contact could cross by mixing spammy messages with nuisance calls,
  neither of which was actually severe enough on its own — and would
  make the two features impossible to tune independently
  (`NUISANCE_CALL_THRESHOLD`/`NUISANCE_CALL_STRIKE_THRESHOLD` vs.
  `STRIKE_THRESHOLD`).
- *Reuses the block escalation, not the message pipeline.* Once a
  nuisance call's strike crosses `NUISANCE_CALL_STRIKE_THRESHOLD`, it
  reaches a block through the exact same `maybeBlockContact`
  (`src/pipeline/escalation.ts`, extracted out of
  `moderation-pipeline.ts` for this) that message strikes use —
  `BLOCK_DURATION_MS`/`BLOCK_JITTER_MS`, the per-contact `escalation`
  toggle, and the block-then-record ordering invariant (see "The
  block/unblock cycle is itself a ban signal" above) all apply
  identically. Two independent strike counters converge on one block
  mechanism, rather than each reimplementing it.
- *Proactive at `offer`, not reactive at `timeout`.* Baileys' `call`
  event fires `offer` when a call starts ringing and (among others)
  `timeout` once it rings out unanswered. "Automatically dismiss the
  call" only means anything at `offer` time — rejecting a call that's
  already timed out is a no-op, the call is already over. So the
  nuisance check (and the reject+warn action) happens on `offer`,
  using the unanswered-call count accumulated from *previous* calls;
  `timeout` itself only increments that count for next time.
- *Distinguishing our own reject from a manual decline.* Once we
  `rejectCall()` a nuisance call, Baileys reports that back as a
  `reject` status event on the same call, indistinguishable on the
  wire from the contact's own phone declining it. Counting it again
  as a fresh "unanswered call" would double-count a call this app
  already turned into a strike a moment earlier. `call-pipeline.ts`
  tracks call ids it rejected itself in a plain in-memory `Set`,
  checked (and cleared) on the matching `reject`/`accept` event.
  Deliberately not persisted: a call resolves within seconds, so an
  entry's lifetime is always short, and a `reject` event that never
  arrives for some `offer` we tried to reject just leaves a few bytes
  sitting in memory until the process restarts — a call id, not
  anything worth building expiry logic for.
- *A per-contact threshold override, not a fixed global number.* The
  motivating case is explicitly asymmetric: two unanswered calls from
  most contacts is unremarkable, but the same two calls from someone
  already harassing you should count immediately.
  `monitored_contacts.call_nuisance_threshold` is a nullable override
  (null = use the global `NUISANCE_CALL_THRESHOLD`), resolved by
  `getEffectiveNuisanceThreshold` — the same null-means-default
  convention `context` already uses on the same table. The
  block-escalation threshold (`NUISANCE_CALL_STRIKE_THRESHOLD`)
  stays global-only, matching `STRIKE_THRESHOLD`'s own precedent — the
  ask was specifically about how much *tolerance* a contact gets
  before being flagged, not a second per-contact number to tune how
  quickly a flagged contact gets blocked.
- *Audit log reuse, not a second log table.* Call events reuse
  `audit_log` via the same synthetic-message trick
  `moderation-pipeline.ts` already uses for `warning_sent` (a
  descriptive `message` string, a faked `Classification`), with new
  `action` values (`call_received`, `call_unanswered`,
  `call_nuisance_warned`, …) rather than a dedicated table. A
  rejected/unanswered call has no message content to preserve the way
  a deleted message does, so the permanence argument for a separate
  table doesn't apply here — and reusing `audit_log` means the
  existing per-contact history view and message explorer pick up call
  events for free.
- *Unverified against a real call.* Baileys exposes `sock.ev.on('call',
  ...)` and `sock.rejectCall()`, and both ride the same linked-device
  connection `block()`/`unblock()` already use successfully — but
  neither had ever been exercised in this codebase before this
  feature. `src/prototype/test-nuisance-calls.ts` (`npm run
  prototype:nuisance-calls`) exists specifically to confirm the event
  shape and that a rejected call actually stops ringing, the same way
  `test-block-unblock.ts` validates block/unblock — see README
  "Validating nuisance-call handling".

## Warning generation must not see the conversation

The first warnings sent to a real contact went wrong in two ways on
`llama3.2:3b`. Shown a slur, the model refused ("I can't fulfill this
request.") and, because any non-empty output counted as success, that refusal
was sent to the contact as the warning. Shown an argument about a family
member, it joined in and took a side, which would have escalated the
conversation the warning was meant to stop.

**Chosen: the warning model never sees the flagged text.** A separate
`detectLanguage` call (`src/classifier/language.ts`) reads the message and
returns one name from a fixed list, enforced both by a schema enum and by a
check on the way out; the warning prompt is then built from that language and
the strike counts alone, and tells the model it has no knowledge of the
conversation. The classifier's category and reason are no longer passed on
either, since a reason like "mentions the mother" is enough to invite
commentary. Applies to nuisance-call warnings too, which used to show the
model the contact's recent messages.

*Rejected: rewording the prompt.* Telling the model not to quote the message
made it echo the insult back; telling it to respond in the message's language
without repeating it did the same. As long as the text is in the prompt, a 3B
model refuses or repeats it.

*The language name is an allow-list, not free text.* It is interpolated into
the warning model's system prompt, and its source is attacker-controlled
input, so a free-text answer would be a prompt-injection channel. A message
in a language outside the list is decoded to the closest listed one (a Basque
message was answered in English), which is a wrong-language warning, not a
failure; extend `LANGUAGES` if a contact needs one.

**Refusals fail open.** `looksLikeRefusal` matches the common English and
French refusal openings and turns them into `{ ok: false }`, so the existing
static-fallback path runs. It is a heuristic on the start of the output, not a
guarantee, which is why the prompt change is the primary fix.

**Cost: one extra model call per warning.** Each call gets its own
`WARNING_TIMEOUT_MS`, so the worst case before falling back is twice that.
Language detection reuses the same model, which is already loaded, so on the
reference hardware it is the cheaper of the two calls.

## Warnings are sent whole or not at all

`sanitizeWarning` used to hard-truncate a generated warning at
`WARNING_MAX_LENGTH` (default 180) and append an ellipsis. The three required
elements of a warning (message removed, sent by an automated system, strikes
remaining) routinely run 140-250 characters in French, so real contacts
received sentences cut off mid-word ("…avant que vous soyez b…").

**Chosen: never truncate.** `checkWarning` (`src/classifier/warning-text.ts`)
now returns `{ ok: false }` for empty, refused and over-long output alike, and
the existing fail-open path sends the static fallback. A cut-off warning reads
worse than a generic one. `WARNING_MAX_LENGTH` stays as a ceiling on what may
reach a real phone, with its default raised to 500: in a sample of nine
generations one degenerated into a ~3,900-character repetition loop, which the
ceiling sends to the fallback.

**One retry before falling back.** An over-long, empty or refused attempt is
retried once (`MAX_ATTEMPTS` in `warning-text.ts`); after an over-long one the
model is told to answer in one sentence of at most 60% of the ceiling, keeping
only "automated system" and the consequence. A plain "use fewer words" barely
moved `llama3.2:3b` (4 of 4 French retries still over a 150-character ceiling);
naming what to drop got 6 of 6 under it. Transport failures (timeout, Ollama
down) are not retried, since that would double the wait before the fallback,
and language detection is not repeated.

*Existing deployments keep their stored value.* Defaults are seeded into the
settings table once, so an instance that already stored `180` keeps it and
will fall back to the static message for any warning over 180 characters until
the value is raised in Settings.

*Rejected: capping generation with `num_predict`.* It would cut the text at a
token boundary, reintroducing the mid-sentence truncation this removes.

## One strike and one warning per incident

A contact who sends one violation as several short messages was struck and
warned once per message: three flagged messages in a burst meant three
strikes and three warnings, so they reached the block threshold in one go
and the chat filled with near-identical notices. Passed messages had the
opposite problem, each decaying a strike, so a run of harmless one-word
messages erased strikes as fast as they were earned.

**Chosen: an incident, not a message, is the unit.** In `runBurst`
(`src/pipeline/moderation-pipeline.ts`) only the first flagged message of a
burst records a strike and sends a warning; every later flagged message is
still deleted, logged as `delete` (shown as "Deleted (grouped)"), and adds
nothing. The same applies to a burst arriving within `STRIKE_COOLDOWN_MS`
(default 5 min) of the contact's last `warning_sent` audit row, which covers a
contact drip-feeding messages further apart than the buffer window. A cooldown
that expires lets the next violation strike again, so sustained harassment
still escalates to a block, roughly one strike per cooldown. A burst with no
flagged message decayed one strike in total (superseded, see "Strikes decay with time, not with clean messages").

*The cooldown is derived from the audit log, not stored.* `warning_sent` is
written exactly when a strike is recorded, so `getLastActionAt` gives the
timestamp with no schema change. `strikes.updated_at` was rejected because
decay also writes it.

*Deletion stays streaming.* Classifying the whole burst before acting would
delay every delete by the total inference time, which on the CPU-only target
is long, so messages are still deleted as each verdict arrives.

**Warning wording.** The model was told "N strikes remain" and translated it
literally, alternating "strike" and "frappes" and sometimes miscounting; it also
called a one-to-one chat a "group" and once emitted an emoji that rendered as
"Voiture de police :". The consequence is now phrased as repeat offences
(French "récidive"), the running count is no longer in the prompt, the prompt
forbids "group" and emoji, asks for under 160 characters and includes one
example, and `sanitizeWarning` strips emoji. The nuisance-call warning shares
the same wording (`src/classifier/warning-consequence.ts`).

## Warning templates for known languages

Even with the prompt fixed (see above), `llama3.2:3b` could not write
grammatical warnings: sampled French had "le prochain récidive vous
bloquerons" and "de l'account", and Polish was unusable ("Two kolejne
récidivy powodują blokadę"). Asking it to translate one fixed English sentence
instead was worse (4 of 6 attempts refused or answered as a chat assistant).
`mistral` 7B wrote readable French, Polish and Spanish, but it is roughly 3x
slower on a fast laptop and its speed on the 2-core reference box is
unmeasured.

**Chosen: fixed, hand-checked text where it exists, the model elsewhere.**
`src/classifier/warning-templates.ts` holds six strings per language
(message removed, stop calling, and four consequences: N more, next, final, blocked)
for English, French, Spanish and Polish. `generateWarningMessage` and
`generateCallWarningMessage` still call `detectLanguage`; if the language has a
template they return it with no generation call, otherwise they generate as
before, and the static `WARNING_MESSAGE` remains the last resort. A templated
warning is also shorter and faster, since it saves the generation call.

*Register is formal in every language* (English neutral, French *vous*,
Spanish *usted*, Polish impersonal), and no wording gender-marks the contact
("bloqué", "bloqueado", "zablokowany" are avoided in favour of "un blocage
sera appliqué"): the notice goes to someone the operator may be in conflict
with, whose gender and preferred form of address are unknown. The first draft
mixed registers (*tu* in Spanish, *vous* in French), which read as incoherent.

*Warnings only claim what will actually happen.* The warning sent with the
threshold-reaching strike used to read "you can now be blocked at any time",
but the block is applied right after it, so contacts were told they had time
they did not have. And for a contact with escalation disabled, every
consequence line ("blocked after N more", "the next one will get you blocked")
was false, since no block ever comes. The pipelines now pass a `blockOutlook`
(`escalation.ts`): `never` when escalation is off for that contact, `blocking`
when this warning comes with the block, `countdown` otherwise. `never` sends
only the notice, with no consequence sentence (and the model prompt for other
languages forbids mentioning one); `blocking` uses the sixth template string,
`consequenceBlocked`.

*Adding a language* is six strings and a test row; nothing else changes.
The Spanish and Polish wording was drafted by an assistant and needs a fluent
reader's review before being relied on.

*Known gap:* the fallback to the model only covers languages without a
template, and the fallback to the static message only fires on failure (error,
empty, refused, over-long). A model that "succeeds" in a language it writes
badly, e.g. Swahili, still sends what it wrote; a larger `WARNING_MODEL` is the
lever for that.

*Rejected: a bilingual English/French default for unknown languages.* It would
be grammatical, but tells a Polish or Turkish contact nothing they can read
where the model's attempt at least tries.

## Signed-in user badge from Tailscale Serve headers

`GET /api/meta` returns a `user` (login, display name, profile picture, tailnet) read from the headers `tailscale serve` sets — `Tailscale-User-Name`, `Tailscale-User-Profile-Pic`, and the tailnet derived from `X-Forwarded-Host` (`<service>.<tailnet>.ts.net`) — and the header shows it as an avatar with name and tailnet. It is `null` when `ALLOWED_TAILSCALE_LOGIN` is unset, so an open instance shows no identity.

It is a visual confirmation, not a second factor: it trusts exactly the headers the login check already trusts, with the same local-forgery caveat as "back to trusting the header" above. Names arrive Q-encoded (RFC 2047) and are decoded server-side; picture URLs are only passed through if `https:`.

**Machine name is deliberately not shown.** Serve sends no device header. It would need a LocalAPI `whois` on the `X-Forwarded-For` tailnet IP, which means mounting `tailscaled.sock` into the container and breaking the "no mounts beyond `auth_info/` and `data/`" deploy invariant. Not verified live; revisit only if the tailnet subtext proves insufficient.

**Diagnostics popover.** Clicking the badge opens a shadcn Popover with the tailnet, WhatsApp connection state, live-update (SSE vs polling) state, last data refresh, uptime and app version. `GET /api/status` backs the server-side rows; the WhatsApp state is a tiny in-memory tracker (`src/whatsapp/connection-state.ts`) written from `connectWhatsApp`'s `onOpen`/`onClose`, since that information previously existed only as a log line. The popover polls `/api/status` only while open.

**App version comes from the git tag, not package.json.** Releases are cut by pushing a `v*.*.*` tag (`release.yml`, `container.yml`), and nothing bumps `package.json`, so it stayed at `0.1.0` and the popover showed a number that matched no release. The container build now passes the tag (via `docker/metadata-action`'s `version` output, so `v0.4.2` becomes `0.4.2`) as the `APP_VERSION` build arg, which the Dockerfile bakes into the image as an environment variable that `src/version.ts` reads. Local runs report `dev`. One source of truth, no version-bump commit per release; `package.json`'s own `version` is now irrelevant to the app.

## Unblocking from the phone closes the local block record

A block stays "active" in the `blocks` table until this app resolves it, so a contact unblocked from the WhatsApp chat kept showing as blocked in the control app, and the scheduler later tried to unblock them again. `src/whatsapp/blocklist-sync.ts` closes the record instead: a `blocklist.update` removal (WhatsApp reports the contact's `@lid`, resolved to the phone-number id the same way the contact directory does) and a one-off blocklist fetch on every connection open, for unblocks made while the app was offline. Baileys never emits `blocklist.set`, hence the fetch.

**Fails open.** An unconfirmed unblock is never recorded: a contact whose identity can't be matched against the list (no known `@lid`), a failed fetch, and a block younger than a minute (WhatsApp may not list it yet) are all left as they are. Both the directory's `@lid` and WhatsApp's own lid mapping count as the contact's identities, so a stale directory entry can't close a block that is still in force.

Strikes are untouched: unblocking from the phone doesn't reset them, same as the manual Unblock button, so the next flag can re-block straight away.

## Strikes decay with time, not with clean messages

A clean message used to decay one strike, and an answered call did the same for call strikes. In production a deleted message earned strike 1, and the next clean message seconds later, a separate burst, took it back to 0: a contact who mixes ordinary chat with violations could never reach the threshold, and the contact page showed zero strikes right after a warning had gone out.

**Chosen: one strike is forgiven per `STRIKE_DECAY_MS` (default 24h) since the contact last earned one**, for message and call strikes alike; 0 disables decay. It is computed on read in `src/store/strike-decay.ts` from the row's `updated_at`, so nothing runs in the background and there is no schema change. A new strike restarts the timer, so sustained harassment never decays. Clean messages and answered calls no longer touch strikes; an answered call still resets the unanswered-call count. For call strikes, `updated_at` is therefore only written by a call strike or a reset, never by an unanswered call.

Deploying it starts decay for existing rows from their `updated_at`, so a strike left untouched for more than a window disappears on the first read.

*Rejected: skipping decay only during the strike cooldown.* After five minutes any clean message would still wipe a strike, so escalation stays out of reach.


## A live demo as a second Vite entry, not a mode of the real app

A public demo and a source of screenshots need the control app running with believable data, but no WhatsApp session, Ollama or SQLite, and no personal data in the repo.

**Chosen: a separate entry (`web/demo.html` → `web/src/demo.tsx`) that seeds an in-memory backend, patches `fetch`/`EventSource` and renders the unchanged `<App />`.** `web/vite.demo.config.ts` builds it into `web/dist-demo/`, so `web/dist/` and the container image are byte-for-byte what they were, and Vercel only needs `npm run build:demo`. The backend mirrors the real pipeline's rules (shadow mode, strike cooldown and decay, block expiry, nuisance calls) in `web/src/demo/engine.ts`, so toggling settings in the demo behaves like the product instead of replaying a canned script. History is generated from a fixed seed anchored to page-load time, so screenshots are reproducible apart from relative timestamps.

The setting manifest in `web/src/demo/settings.ts` is a copy of `src/store/settings.ts`, because the frontend cannot import the backend's drizzle-bound module; a change to one needs the same change in the other.

*Rejected: a `VITE_DEMO` flag in `main.tsx`.* It keeps one entry point but puts the mock behind a runtime branch in the bundle the container ships, and a forgotten flag would serve fake data from a real deployment.

*Rejected: reusing Storybook's `controlDataRoutes`.* It is a handful of static fixtures; the demo needs state that evolves (strikes, blocks, new messages), which is a different shape.

*Rejected: generated SVG avatars.* They looked like cartoons next to a real contact list, which defeats the point of the screenshots.

*Rejected: committing downloaded portraits.* randomuser.me sources its photos from UI Faces, whose free images are for non-commercial mockups and may not be redistributed, so the demo links to randomuser.me's own URLs (3-5 KB each) instead of copying them into the repo. Shops, scam senders and unsaved numbers get no photo, and any failed load falls back to initials. The only AI-generated faces found with a clear public-domain licence (Wikimedia Commons) number about seven, too few to fill a contact list.

## Generated incident warnings (experiment)

The fixed per-language templates cannot say how many messages were removed,
cannot give a reason, and cover four languages. `WARNING_GENERATED` (off by
default) has the warning model write one warning per incident in the contact's
language instead, from the removed-message count, the classifier's
category/reason and the consequence.

**Warnings now go out once the burst is classified.** `runBurst` used to warn at
the first flagged message, before it knew how many would follow. Every flagged
message is now deleted immediately and one warning follows, so a slow model
never delays a deletion. A burst's later messages are classified without the
warning in their history.

**This relaxes "Warning generation must not see the conversation"**: the model
now sees the classifier's `reason`, a paraphrase of the abusive text, though
still never the text. The guard is output-side: a warning that repeats 12+
characters of a reason fails open to the templates, then `WARNING_MESSAGE`.
`npm run warnings:eval` includes adversarial reasons (family member, injected
instruction).

**Scratch criteria:** p95 latency above `WARNING_TIMEOUT_MS` on the target
hardware, or any refusal, side-taking or echo in the eval, means leaving the
setting off.

**Measured on the 4-core CPU-only production box** (12 cases, median / p95):
`llama3.2:3b` 8.6 s / 14 s but garbled French; `qwen2.5:7b` unbounded 16 s /
92 s, with a timeout and a Polish repetition loop (Qwen2.5 is weak in Polish);
with `WARNING_MAX_TOKENS=150` and `WARNING_REPEAT_PENALTY=1.1`, 16 s / 34 s (the
first call is the cold start), no loops, and fluent output in English, French,
Spanish, German, Portuguese, Russian and Japanese. Decode runs at about 6 tok/s,
so an uncapped loop reaches the 90 s timeout; the token cap is what bounds it.
Swahili and Arabic are out of scope.

**The operator chooses the model.** Settings lists the installed models and
shows the pull command for a missing one, so a different language mix means a
different model, not a code change. The `warning_sent` audit row records
whether the text was generated, templated after a failed generation, or the
static fallback.

## Unanswered calls decay with time

The unanswered-call count only ever went up until the owner answered a call, so a contact ringing once a week eventually reached `NUISANCE_CALL_THRESHOLD` and had calls rejected and struck.

**Chosen: one unanswered call is forgotten per `UNANSWERED_CALL_DECAY_MS` (default 24h) since the contact last called unanswered**, reusing `settleStrikes` on read like strikes do. It needs its own clock: `call_strikes.updated_at` already belongs to call strikes, so migration 0002 adds `unanswered_updated_at` (default 0, which forgives counts that predate it). A new unanswered call restarts the timer, and so does a rejected nuisance call (it never produces the 'timeout' that would), so a contact who keeps calling stays over the threshold until a full window passes without a call. Answering a call still clears the count at once, and 0 disables decay. At the defaults, one unanswered call a day never accumulates, while a burst still reaches the threshold.

*Rejected: a sliding window of timestamps.* It would need a table of call times for the same behaviour.

Pausing a contact skips both messages and calls (`index.ts` drops their events before the pipelines); unlike turning moderation off it keeps strikes and blocks, and strikes keep decaying meanwhile.

## Crash-safe WhatsApp session storage

Hardening against an unclean shutdown. Baileys'
`useMultiFileAuthState` rewrites `creds.json` in place and, when that file
fails to parse, silently substitutes `initAuthCreds()` — an unlinked session.
A file truncated or zero-length by a power cut would therefore become a
brand-new device that shows a QR nobody is looking at, times out (status 408,
which `connection.ts` treats as reconnectable), and loops, with the fresh
credentials overwriting what was left on disk.

`src/whatsapp/auth-state.ts` replaces it with the same on-disk layout, so an
existing `auth_info/` works untouched, and three guarantees. Every write goes
to a temp file, is fsynced, then renamed over the target, with the directory
fsynced once per batch — a reader sees the old file or the new one, never a
half. `creds.json` is mirrored to `creds.json.bak` on every save and restored
from it at load when the primary is missing, empty or unparseable. When
neither is usable the corrupt file is renamed to `creds.json.corrupt-<ts>`
rather than deleted or overwritten, and the app starts unlinked on purpose.

An unlinked session now reports `awaiting-link` ("Needs linking" in the
header popover) instead of `reconnecting`: the socket has no `creds.me`, so
the close that follows each QR timeout is a wait for a scan, not a dropped
connection. Atomic replacement can't repair a file corrupted by an older
release — those sessions need one relink, after which they are protected.

## Exit on sustained DNS failure so the container re-copies the host resolver

After a power cut the container sat on "Reconnecting" for good while the host
itself resolved names fine. With `network_mode: host`, Docker copies the
host's `/etc/resolv.conf` into the container once, at start. On boot
`restart: always` launched the container two seconds after `tailscaled`, before
Tailscale had written its nameservers, so the snapshot had no `nameserver`
line at all: every lookup went to `127.0.0.1:53` and failed with `EAI_AGAIN`,
which Baileys reports as a 408 and `connection.ts` retries forever. The host
recovered; the container's copy never does, short of a restart.

`src/whatsapp/dns-failure-watchdog.ts` counts a close as a DNS failure only
when the underlying error code is `EAI_AGAIN` or `ENOTFOUND`, and exits the
process (code 1, through the normal graceful shutdown) once that has been the
only kind of failure for `DNS_FAILURE_RESTART_MS` (default two minutes). The
restart policy then brings the container back with a fresh copy of the file.
Any successful open or any non-DNS close resets the clock, so a flaky link
never trips it; a genuine multi-minute outage costs one cheap restart per
window, which is harmless. Fixing the boot order on the host
(`After=tailscaled.service` for `docker.service`) removes the cause, but the
app can't assume operators did that.

## Alert when WhatsApp stops being moderated

The session has dropped without anyone noticing, and nothing received in the
meantime was moderated. The status popover only showed it to someone who
opened it.

`src/alerts/outage-monitor.ts` checks every 30 seconds and reports an outage
through a banner in the control app, a push notification on every device that
asked for one, and, if a URL is set, an ntfy notification. WhatsApp itself can't
carry the message, since it is the thing that is down. Web push needs no second
app (see [Web push alerts](#web-push-alerts)); ntfy is one HTTP POST with no
dependency or account, can be self-hosted, and works where a browser can't.

- **Brief drops stay quiet.** A disconnection is reported after five minutes;
  a logout or stalled delivery at once, because neither fixes itself. A
  connection counts as back only after a minute open, so one that keeps
  flapping is still an outage.
- **"Open" is not proof of moderation.** Baileys delivers messages one at a
  time, so one hung decryption stops everything while its keep-alive still
  succeeds. `src/whatsapp/delivery-watchdog.ts` compares the message stanzas
  WhatsApp sends with the readable messages Baileys emits: three in and none
  out for five minutes is a stall. A quiet account never triggers it.
- **Downtime of the app itself counts.** The last healthy time is stored in
  the settings table, so after a power cut the recovery notice gives the whole
  gap. Nothing can be sent while the host is down; that needs an external
  monitor.
- **No personal data leaves.** Notices hold a state and a duration only.

## Catching up after an outage

WhatsApp holds messages back while the device is disconnected and hands them
over on reconnect. They used to be ignored for good, because Baileys emits them
as `append`, the same type as this app's own sends, and moderating those would
have the bot judge its own warnings.

- **The raw stanza tells the two apart.** A held-back message carries an
  `offline` attribute, and this socket's own sends never arrive as a stanza
  (`src/whatsapp/replayed-messages.ts`). *Rejected: accepting any `append` that
  isn't `fromMe`*, which would leave out the user's own replies. Without those,
  hours of banter look one-sided and get flagged.
- **Messages older than `MISSED_MESSAGE_MAX_AGE_MS` are left alone**, 24 hours by
  default. That is the strike decay window: a strike for anything older would
  have faded by now. The age comes from WhatsApp's server, not the sender.
- **A contact's backlog is one incident**, normally one burst: every flagged message is
  deleted, but it earns one strike and one warning. Reconnecting must not take
  someone from no strikes to blocked.
- **Each missed message is judged with the history of its own moment**, reloaded
  from the audit log, since a backlog can span hours with replies in between.
- **A message edited during the outage reaches the app already merged**, with its text
  under `editedMessage`, so `extractMessageText` looks there too.

Limits:

- After a logout there is no held-back queue. Linking again only brings a history
  sync, which isn't moderated.
- An edit that reaches the app apart from its original is moderated whatever its age,
  because Baileys reports edits without the stanza they came in.
- A contact's live messages wait behind their backlog, which can take minutes with
  a local model on a CPU.
- Stopping the app during a catch-up can lose what is left of it, because WhatsApp
  counts those messages as delivered.


## Keep libsignal session dumps out of the container logs

`docker compose logs app` carried full `SessionEntry { ... }` dumps: libsignal
calls `console.info("Closing session:", session)` (and the same for opening and
pruning a session) with the whole record, which includes the ratchet's
ephemeral private key and the root key. Those calls bypass Baileys' `logger`
option, so the `pino({ level: 'silent' })` in `connection.ts` never saw them.
`auth_info/` is a credential and is treated as one; the container logs are
shared far more freely, so the same key material must not end up there.

`src/cli/libsignal-log-filter.ts` wraps `console.log/info/warn/error/debug`
at startup (`index.ts`) and drops a call when its first argument starts with
one of libsignal's three session messages or any argument is a `SessionEntry`
(by class name, or by the `currentRatchet` + `indexInfo` shape in case a
bundler renames it). Everything else passes through, and the app's own pino
output writes to the stream directly, so it is unaffected. The closed/opened
session events themselves are not preserved in a redacted form: they carry no
information the app acts on, and a dump that is safe today is one libsignal
version away from not being.

## Ask WhatsApp Web for the protocol version on every connect

Baileys ships a fixed protocol version. Once WhatsApp stops accepting it, every
connect closes with 405 and the app reconnects forever, which is what happened
to a deployment on 1 December 2026. `connectWhatsApp` now fetches the current
version before opening each socket. A failed or slow fetch falls back to the
bundled version, and the next reconnect tries again.

## Liquid Glass UI for the controls, shadcn for everything else

The control app's floating and tactile controls use
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) (MIT), copied
verbatim into `web/src/components/liquid-glass/` from upstream commit
`eb79ea7`. Rows, cards, tables, inputs and sheets stay shadcn: the kit's own
guidance is glass on controls and plain panels.

The kit's default lighting is off everywhere (`web/src/lib/glassLook.ts`, passed
through the `optics` prop). On a white page its highlights clip and leave a grey,
pressed-in pill; on a dark one the rim light, inner shading and mirrored
surroundings each draw their own band, so one edge reads as three. What is left
is a tint, a frost and one hairline. Glass that carries text (the profile menu,
the unsaved-changes dialog) is also nearly opaque and does not bend, because a
bent, saturated page shows behind text as streaks and blobs of colour.

`GlassPill` also keeps the glass from swelling: a bar that grows leaves its tabs
behind, and the light the kit adds on a press hid the label in dark mode.
Main actions (Save, Unblock) are `GlassActionPill`, a solid capsule that does
swell. The kit's own action button splits a droplet off for its icon, which is
more show than a settings form needs.

Selects are `GlassSelect`: a `GlassPill` that grows into its list, in the same glass
as the tabs and the profile menu. The kit's popup was tried first. It takes no
`optics`, so its own shadow and rim showed as a second outline, and it brings the
options in one by one after the glass, which took about a second on a slow device.
A plain quarter-second opening was tried next and no longer felt like glass. It now
wobbles and drifts like the profile menu, a little quicker, with the list readable in
about 0.2 s. The list lies over its capsule, so a mouse button let go where it was pressed
chooses nothing. The choice between this machine and an online service is a
`SegmentedChoice` instead, with the glass and lens of the app's tabs: it decides who
gets to read the messages, so both answers are in view. It is a little wider than the
settings below it, or it would not look like it switches them.

The profile menu is `GlassMorph`, not the kit's popover. The popover hands over
between the control's glass and the panel's, so the contents vanish, an empty
bubble reshapes, and the label returns in one frame. `GlassMorph` resizes a
single `GlassPill` on a spring and cross-fades the contents on it. While
it grows it dips, drifts up and outwards, and settles a moment later, as the
kit's does: pinned to one corner it only stretches. The corner radius goes
straight from the pill's to the panel's, because a rounder shape half way reads
as the corners growing and shrinking back.

Glass pictures everything on the page under its box, including what lies above
it, and keeps that picture until it next redraws. Anything that slides over a
glass control (sheets, the detail pane) therefore carries `data-glass-skip`, or
its colours stay in the glass after it closes.
The reverse holds for glass on such a layer: it would look past its own layer to
the page hidden below, so `GlassPill` limits its `backdrop` to the nearest
`data-glass-skip` ancestor.

Three things made the panel transitions stutter once the glass was in. The kit's
cursor light redraws every glass on every mouse move, so `GlassPill` turns it
off. The switch shaders compiled on the first switch, which meant while the
contact pane was sliding in, so `warmGlassControls` does it when the page is
idle. The sheet overlay's `backdrop-blur` was worked out again on every frame
that the glass beneath it moved, so the overlay only dims.

On phones the Settings/Policy/Activity actions moved from the header to a bar
floating over the contact list, which is where the refraction has something to
bend and where a thumb reaches. They are tabs, with a Contacts tab selected
while no panel is open: the kit's lens needs a resting selection to travel from,
and three equal buttons in one pill read as a single button. Arrow keys only
move focus, because selecting a tab loads
another page. The kit draws through WebGL2 and falls back to
plain CSS without it, except its switch, which would be invisible; `GlassSwitch`
renders the shadcn switch in that case.

The kit has nothing for a device that can draw the glass but not smoothly, nor
for the system's reduced transparency setting. `web/src/lib/solidGlass.ts` adds
both: glass controls become opaque CSS. Speed is measured while the tabs or the
profile menu move, not guessed from the device, and three choppy animations in a
row turn the glass off for that tab session, so a device that was only busy gets
it back. The limit is 25 frames a second because phones in low power mode hold
pages to 30. Safari does not report reduced transparency (December 2026), so
there only the speed check applies.

The cost is bundle size (about 125 kB more gzipped JavaScript) and a dependency
on `@ui-sdk/*`, which is in beta and therefore pinned exactly. Both are
acceptable for a single-operator app served over a LAN or tailnet.

## The main page as grouped lists

The overview and the contact list follow the inset grouped lists of iOS and macOS
Settings: borderless grey groups, hairlines inset to the text, one switch per
row. They share the `--group` tokens in `web/src/index.css`.

**Colour marks exceptions.** The KPI tiles each had a gradient, an icon pattern
and a coloured number, so a routine count was as loud as an error. They are now
Reminders-style tiles: a solid badge and the label share the left edge, the number
sits opposite the badge, and only the badge is tinted. A first attempt put a small
badge in front of the label, which pushed the label out of line with the number
under it. Likewise a row shows strikes and a block only when there are some; "0/3"
and "Not blocked" on every line hid the few contacts that needed a look.

**On phones the KPIs scroll away and only the search field sticks.** They used to
stay pinned and collapse, which took a third of the screen and a scroll-driven
`--collapse` mechanism.

**Rows use `ModerationSwitch`, not `GlassSwitch`.** A glass switch keeps its own canvas
and sets `touch-action: none`, so one per contact would cost a canvas each and stop the
list from scrolling when a touch lands on a switch. The rows were plain CSS for that
reason, but then they neither turned to glass nor could be dragged, unlike the switches in
Settings. A row's switch is now CSS at rest, and `SwitchLens` draws the kit's glass over it
from the press until it is back at rest. A list of any length therefore holds no canvas
while nobody touches it, and normally one while somebody does.

- `SwitchLens` is a drawing only. The button under it keeps the focus, the keyboard and the
  screen reader label. It is built from the kit's own parts, with the numbers its switch
  doesn't export copied to `switchShape.ts` and `switchGesture.ts`: check them when the kit
  is updated.
- `touch-action: pan-y` leaves vertical scrolling to the browser and sideways drags to the
  switch. A touch raises the glass after 80 ms, so a scroll that starts on a switch doesn't.
- **The list holds still while a switch is in use, and for 500 ms after** (`useStillList`).
  The change is sent at once, but its row used to leave for the other section before the
  switch had arrived, and an incoming message could move the row out from under the finger,
  so that the click landed on another contact.

**A row says its state on the left and holds its controls on the right.** Time or
block, then strikes, share the second line at every width. Strikes used to sit between
the buttons and the switch, so no button lined up with the one in the next row.

- **Row buttons are words without icons** (`RowAction`), all of one width. The icons were
  a lighter weight than their labels, and Block's repeated the sign that marks a blocked
  contact. *Rejected: icons alone*, which were unclear.
- **Hidden buttons lie over the end of the text** instead of keeping room for themselves,
  which used to cut names short on every row. They carry the row's own colour
  (`--row-fill`), so whatever sets the row's background must set that variable.

**Message history is hidden on touch screens**, where nothing can hover to reveal
it. It is one tap away on the contact's page.

**The list animates its own reorders (`useListReorder`), not `@formkit/auto-animate`.**
That library caches each row's position in the window and only notices the window
scrolling, but here a pane scrolls. A message arriving after a scroll sent every
row flying by the distance scrolled, over the header and the KPIs. Positions are
now relative to the list. A contact with a new message fades in at the top and the
rows it passed slide by one place, rather than it crossing the whole list. Once the
top of the list is out of view, the scroll position follows the rows being read, so
a contact going above them doesn't move them. The browser's own scroll anchoring is
off because it can follow the contact that moved, which threw the desktop list back
to the top.

**The page only holds the contacts near the visible part of the list (`VirtualList`).**
The panes animate their width, so with 750 contacts every frame laid out every row:
about 10 frames in 0.9 s, against 50 now, whether there are 750 contacts or 10,000. The
speed check in `solidGlass.ts` can't tell whose fault slow frames are, so it also turned
the glass off on a laptop that draws it easily.

- **Rows declare their height** (`ROW_HEIGHT_REM`), so that rows that were never drawn
  have a position, which the scroll bar and the reorder animation need. A row's classes
  must add up to it.
- The row last focused stays in the page wherever the list is scrolled to, so the keyboard
  focus and an open Block menu survive.
- The browser's own find in page only sees the rows that are drawn, so on the Contacts
  page Command/Control+F goes to the app's search field, which covers every contact. A
  second press in the field still opens the browser's search. Other pages keep it.
- `ContactList` is memoized with handlers that keep their identity, and a refresh keeps the
  objects of contacts that didn't change, so neither re-renders rows for nothing.
- *Rejected: `content-visibility: auto` on every row.* It was enough at 750 contacts but not
  at 5,000, where the rows' own boxes still had to be laid out on every frame.

**`GET /api/contacts` reads each table once.** It ran several queries per contact, which
held the event loop, and with it moderation, for about a second at 5,000 contacts. The app
asks for the list again on every incoming message. It now takes about 20 ms.

**On phones the header follows Apple's own apps**: a one-word large title, one line under
it, and a small centred title that takes over at the top once the large one has scrolled
away (`PhoneTitleBar`). The desktop headings wrapped to a different height on each page
there, which also moved whatever came below.

**The app is called Curtain**, after the "digital curtain" it was described as from the
start. "Moderation control" named the feature, not the app. The repository
(`WhatsApp-curtain`), the image and the suggested Tailscale Service (`whatsapp-curtain`)
carry the longer name, because "curtain" alone says nothing in a list. The image name
follows the repository's (`container.yml`), so `compose.yml` must change with it. A
deployment on the old image name keeps running but gets no new releases. The manifest's
`id` stays `/`. `compose.yml` sets no project `name:`: Compose would then look for the
Ollama models in a new, empty volume on every existing install.

**The KPI tiles that the Contacts and Activity pages share stay on the same pixel.** Both
draw them with `StatGrid`, in the same order and columns, and Activity adds its own two
tiles after them. The app loads the numbers once for both, so they don't turn into
placeholders on the way. On phones Activity opens as far scrolled as the contacts were, as
long as the tiles are in view. If something above the tiles differs, such as an error
banner, `useTileGlide` slides them.

**Activity's own cards continue that grid.** Its two tiles used to be twice as wide as the
ones above, which put each number far from its label, and the categories hung beside them
under a heading of their own, out of line. The second row now has the same columns, with
the categories across two of them, titled inside the card and as tall as a tile.

- The categories are a ring, because bars for five of them can't fit in a tile's height.
  Its legend prints every count, so nobody has to compare the arcs by eye. It shows four
  slices at most, the last one summing the rest.
- The ring is as tall as the text beside it, so it grows on phones, where the legend takes
  four rows.
- The slices are greys: orange and red already mean a warning and an error on this page.
- Spellings of one category are merged for display (`topCategories`). The classifier picks
  the label freely, and "guilt-tripping" and "guilt_tripping" were counted apart.

## Settings, Policy and Activity as pages, not sheets

The toolbar became tabs, but picking one still slid a modal sheet over the page and
covered the tab bar. Each tab now swaps the content under the header, on phones
too, so the bar stays the one place to navigate from. The resizable sheet and its
width hook went with it.

- An open contact belongs to the Contacts page. Another tab hides it, and coming
  back shows it again with any unsaved context.
- The contact list stays mounted but hidden, which keeps its search and scroll
  position. The other pages mount on demand: each holds a `/api/events` stream, and
  browsers allow six connections per host over HTTP/1.1.
- An unsaved policy edit therefore lives in `App.tsx`. Closing the sheet used to
  discard it, but nobody expects switching tabs to.
- The `openPanel` query parameter keeps its name so existing links still work.
- A page opened over a contact is laid out at its final width from the first frame
  (`--page-width`), because following the pane wrapped the long Settings descriptions
  again on every frame, about 20 layouts in half a second. Having the pane uncover it
  looked abrupt, so it now waits out of sight behind ghosts (`GhostSwap`): shapes
  without text that do follow the pane. They give way after 400 ms, when the pane has
  covered 98% of its way. Activity's tiles follow the pane themselves, and stay where
  they were on the Contacts page. Switching tabs with no contact open shows no ghosts.

## Two contact columns on wide screens

The page was one 960 px column however wide the window was. Stretching it would only
have moved each switch further from its name, so from 1400 px the two sections of the
list, Moderated and Other contacts, sit side by side, and each scrolls on its own.
The KPI tiles share the columns' gap, so two of them line up with each column. The
search field covers both columns and sits under the tab bar, which leaves
more height for rows. Below 1400 px nothing changed.

- **Opening a contact keeps both columns.** The contact pane takes 36% of the window
  (500 to 760 px) there instead of half, because a list that drops to one column
  mid-slide reads as a different page. `web/src/lib/paneLayout.ts` picks 1400 px as
  the narrowest window where that fits.
- **Content stops at 1760 px**, where a row is as wide as it was in the old column.
- **The other tabs share the width**, or the tab bar would jump on every switch.
  Settings splits into two fixed columns, and the policy text keeps a readable line length inside a full-width field.

**Scroll bars float over the contents (`OverlayScrollArea`).** With a mouse plugged
in, macOS draws classic bars: a pale strip beside every scrolling area, white even in
dark mode, that also pushed the rows out of line with the KPI tiles. The bars are now
Radix's, thin and only there while the pointer is over the area. Phones keep their
native ones. `html` also declares its `color-scheme`, so what the browser still draws
itself (the policy field, menus) follows the theme.

## Opening a contact's chat through wa.me

The top of a contact's page links to `https://wa.me/<number>`, not `whatsapp://`. It
works on phones and computers, and without the app installed it leads to WhatsApp Web
instead of doing nothing. WhatsApp only links to a chat by phone number, so a contact
known by their `@lid` alone gets no link.

## A screen for an unreachable server, and an installable app

With Tailscale off, opening the control app gave the browser's own error page, and
losing the connection later left a stale page with a red banner. `ServerGate` now
covers the app with a screen that says what is probably wrong. A service worker
(`web/src/service-worker/sw.ts`) stores the app's own files so that the screen can
open at all without the server, and a manifest makes the app installable.

- **The screen names the likely cause.** No network on the device, a gateway error
  (the proxy answers, the app does not) and no answer at all are told apart. Only
  an address ending in `.ts.net` points at Tailscale; the browser can't see
  whether it is on, so the wording stays a question.
- **`navigator.onLine` alone doesn't decide that the device is offline.** With
  Tailscale off it was seen reporting no network, so the screen said "You're offline"
  instead of asking about Tailscale. When it says so on a `.ts.net` address, the page
  now sends a request to `controlplane.tailscale.com`, and any answer, an error
  included, means that the internet works. So does a timeout, because a device
  without a network fails at once. The request carries no cookies or referrer, and is
  made in no other case.
- **"Open Tailscale" appears only where a link to the app is known to exist.** Android,
  iOS and macOS register `tailscale://`; no such link was found for Windows or Linux,
  so only "Try again" shows there. Android takes just `tailscale://navigate/…`, from
  Tailscale 1.104 (September 2026), and through an `intent:` address so that a missing
  or older app leads to the Play Store instead of nothing. The link opens the app but
  can't turn the VPN on: Tailscale refuses that on purpose.
- **Nothing from `/api` is stored.** Contacts, messages and photos stay off the
  device, so there is no read-only offline mode.
- **The page is network first, with a 3 second limit.** Storing it first would open
  faster but run the previous release once after each update. The limit is there
  because requests to a tailnet address hang when Tailscale is off.
- **An app that had loaded stays mounted under the screen**, so an unsaved edit
  survives. One dropped request is not enough to cover it: a second probe has to
  fail too.
- **`subscribeControlEvents` replaces the bare `EventSource`s.** A browser gives up
  on a stream for good after an error status, which is what Tailscale Serve sends
  while the container restarts, so the page silently fell back to polling. It now
  reopens, and refetches what it missed.
- **The worker is written by hand** rather than with `vite-plugin-pwa`: it is short,
  and the only generated part is the file list (`web/serviceWorkerPlugin.ts`).
- **The manifests and app icons are never stored.** The browser reads them when it
  installs or refreshes the app. Answered from the store, the first visit after an
  update handed it the previous release's manifest, so v0.6.1 could be reinstalled and
  still get the white navigation bar.
- **Plain-HTTP LAN addresses get no service worker**, because browsers only allow
  one over HTTPS. There the screen appears only when the connection drops while the
  page is open.
- `sw.js`, the manifest and the icons are served without the identity check, like
  the bundle: they contain nothing personal.

## The header in the title bar of the installed app

The manifest asks for Window Controls Overlay, so Chrome and Edge on a computer can
draw the page under the window buttons. Without it the installed app has an empty
title bar above a header that already looks like one. Safari has no equivalent and
keeps its own title bar.

- **From 1024 px the profile pill and the tabs sit in the title bar**.
  `web/src/lib/titleBar.ts` moves an end of the row in only when it would run under the
  window buttons, so the row stays in line with the content wherever it can.
- **The pills are 40 px tall, taller than the bar itself allows.** At 32 px they fitted
  it but looked shrunk. Only the sides of the bar are taken by the window buttons, so
  the row may hang below it, 6 px below the buttons' centre on a Mac. The area that
  drags the window grows with it. Text and icons keep their normal size, and the
  profile shows one line, since two would touch the pill's edges.
- **The header changes size and place as one when the title bar is switched on or
  off.** The row moves with Motion and the pills resize with CSS transitions of the
  same time and curve (`paneMotion.ts`), only during the switch, or they would trail
  behind a window being resized.
- **Narrower windows and the contact pane start below the bar.** Their top corners
  hold a page title and a back button, not a toolbar.
- **The free area is read in JavaScript, not from `env(titlebar-area-*)`**, because
  the insets depend on where the list pane is, which is also computed there.
- The live demo links the manifest too, so a preview can be installed to try this.

## Keyboard and updates on phones

- **The keyboard slides over the page (`keyboardOverlay.ts`).** On a phone, Chrome
  shrank the page as soon as the keyboard was asked for, before it had slid in, and
  the window's white background showed in between. With the VirtualKeyboard API's
  `overlaysContent` the page keeps its size, so nothing shows through. The page then
  has to keep the focused field in view itself: `--keyboard-height` gives it room to
  scroll and the field is scrolled up as the keyboard opens. A pop-over is moved by
  scrolling the page its button is on. Safari and Firefox lack the API and keep
  their own behaviour.
- **Pulling down no longer reloads the app** (`overscroll-behavior-y: none`). It was
  easy to do by accident and lost the place in the list. The live connection keeps
  the data current, so the only use left was getting a new version.
- **A notice offers a new version instead.** `appUpdate.ts` fetches the page when the
  live connection opens, which it does after a server update restarts it, and when
  the app comes back to the front, and compares the built files it names with those
  running. The service worker's own update event was not used: it does not exist
  without HTTPS, and it also fires for a page that is already new. The app never
  reloads by itself, which could throw away an unsaved edit.
- **The notice shares the save pill's spot** (`SaveToast`), which holds one message:
  a failed save first, then a save under way, then the update. In the page it pushed
  everything down when it arrived, and a second floating message could overlap the
  first. It can't be dismissed: updating is one tap, and an old page may not get along
  with a newer server.

## System bars of the installed app on Android

In dark mode the bar with the gesture handle stayed white. Chrome fills that bar with
the manifest's `theme_color`, which is one fixed colour for both schemes, and unlike
the status bar it ignores the page's `theme-color` tags.

- **The manifest has no top-level `theme_color`.** Chrome then uses its own light or
  dark colour for the bar, which follows the phone, as this app does. The shade is
  close to the page's but not identical. The status bar still takes the exact colour
  from the two tags in `index.html`.
- **`color_scheme_dark` holds the dark colours** for the browsers that read it. It is
  in the W3C draft and in WebKit; Chrome has not implemented it yet
  ([crbug.com/383165202](https://crbug.com/383165202)), so there the launch screen
  stays white. Once Chrome does, add the light `theme_color` back.
- **The page is drawn behind the bar where the browser allows it** (`viewport-fit=cover`),
  so contacts scroll past under the gesture handle. An ordinary Chrome tab does it
  already. Chrome keeps it off for `standalone` apps
  ([crbug.com/407420295](https://crbug.com/407420295)) unless
  `chrome://flags/#web-app-short-edges-cutout-mode` is set to "Enabled (Standalone also
  enabled)", and the insets are then 0, so nothing moves. The colours above are still
  needed until that is the default.
- **Where the bar stays solid, contents fade out just above it** (`BottomEdgeFade`)
  instead of ending in a hard cut. A bottom inset means that the page reaches behind the
  bar, so the fade is sized from it and disappears there with no browser detection.
- **Only the bottom edge shows contents behind it.** The page starts below the status
  bar, or the sticky search field would run into the clock. Anything placed at a screen
  edge uses the `--safe-*` and `--floating-bottom` variables in `index.css`.
- An app that is already installed changes only when Chrome next refreshes it, up to
  about a day later; reinstalling it is immediate.

## The app icon: a two-tone shield in the WhatsApp bubble

The icon keeps WhatsApp's bubble, so the app is easy to place, and swaps the phone for
a shield. The right half is dimmer because a solid shield reads as a heart at small
sizes. A curtain was tried first, but it needed the edges of the icon, which some
systems crop. A lock was dropped because WhatsApp uses one for locked chats.

## Size of the glyph in the app icons

The glyph fills 71% of the icons, as in WhatsApp's own, except on Android, where it
stays at 50% and centred so that the bubble and its tail sit well inside a round icon.

Chrome uses the maskable icon for both the Mac Dock and Android, and a manifest can't
tell them apart. `applyMacManifest` therefore points the page at
`manifest-mac.webmanifest` on a Mac. The two files must stay identical apart from that
icon, which a test checks. Android keeps the address its installed apps already use.

## Notices, save feedback and field notes

Warnings were red paragraphs in an outlined box, and each screen reported saves its
own way: a word under the Settings title (out of view once scrolled), a button label,
text next to a field, or a banner that an open contact covers on phones.

**A notice (`Notice`) is a grey card with a coloured badge**, like the KPI tiles. The
text stays neutral, which also fixes its contrast: `--destructive` on `--group` is
4.4:1 in light mode, under the 4.5:1 minimum.

**Shadow mode is a caution, not an error.** It is the safe default. The notice leads
to the switch and has no "Turn off" button, because turning it off starts deleting
and blocking at once. Settings shows no notice: the switch is its first row and
carries the warning itself.

**One pill (`SaveToast`) reports every automatic save**, through `trackSave` in
`web/src/lib/saveFeedback.ts`.

- It holds one message, so quick edits can't pile up. "Saved" appears only after the
  server has accepted everything in flight.
- A failure has no timer. It stays, across pages too, until it is retried, replaced by
  a newer save of the same thing, or dismissed. Pages get extra room at the bottom
  meanwhile, or it would cover the policy's Save button on phones.
- Retry sends the change again. The old banner's Retry only reloaded the settings,
  which cleared the error and lost the edit.
- Unblock and reset don't get a "Saved": an unblock that WhatsApp refuses still
  answers with a success status, and only its message says otherwise.
- It is the glass of the phone's tab bar, tinted and frosted enough to read over a
  list. An open contact shows the pill in its own pane instead of the page's one:
  glass pictures only the layer it is on, so over the pane it would show the page
  hidden beneath.

*Rejected: sonner, shadcn's toast.* Its stacking, timers and swipe to dismiss would
all have to be turned off, and it can't centre itself on the contact pane.

**Explicit Save buttons (policy, moderation context) answer by themselves** through
`SaveButton`, with no pill.

**A `FieldNote` sits under the control's description**, on the left where the text is
read. A rejected value goes back to what the server holds, and the note says so.

## Blocking by hand

WhatsApp can only block for good, and only from inside a chat. The control app now
blocks any individual contact for a few days, until a date, or with no end
(`src/override/manual-block.ts`, `POST /api/roster/:contactId/block`).

- **It ignores shadow mode and the escalation switch.** Both restrain what the app
  decides by itself; here the operator decided.
- **The end is exact, with no jitter.** The operator picked a time and is shown it. The
  jitter exists to break up a repeating automatic cycle, and blocks started by hand
  don't repeat on a schedule.
- **No end date is `unblock_at = NULL`**, not a date far in the future, so nothing can
  mistake it for a real time. The API refuses a request without `unblockAt`, because a
  lost field must not turn into an endless block.
- **Blocking someone already blocked moves the end** of that block without calling
  WhatsApp. The record is checked against the WhatsApp blocklist first: after a missed
  unblock from the phone, moving the end of a stale record would block nobody.
- **A refused block is an HTTP error**, so the save pill keeps it on screen with a retry.
- **Manual blocks count as recent blocks for growing durations.** Telling them apart
  would need another column, and a contact blocked by hand has usually earned it.
- **The presets block at one press.** They are the point of the feature, and Unblock
  appears in the same place.
- **The date and time fields are the browser's own**, which phones show as their native pickers.
  *Rejected: shadcn's calendar*, which adds a date library and still has no time field.

## Undoing a wrong removal

Marking a removal as a mistake used to mean resetting strikes and deleting the warning
by hand. Feedback on a verdict (`src/override/feedback.ts`,
`POST /api/audit-log/:id/feedback`) now does both, and the classifier sees it.

- **The removed text goes to the operator's own chat.** "Delete for me" has no reverse,
  and Baileys offers no way to put a message back. *Rejected: sending it again in the
  original chat*, where the contact would receive their own words from the operator.
- **The strike belongs to everything its warning covered.** A burst is one incident with
  one strike and one warning, so both stand while any of its messages was rightly
  removed. Marking the last one gives back the strike, unless it has decayed or been
  reset, and withdraws the warning. A withdrawn warning opens no cooldown, or the next
  real violation would be removed without a strike.
- **A block records the message that caused it** (`blocks.cause_audit_log_id`), so only a
  block that rested on the strike is lifted. Changing its end by hand clears the cause:
  it is the operator's block from then on.
- **The contact is unblocked first**, before the warning is deleted, because a deletion
  may not reach someone who is still blocked.
- **A step WhatsApp refuses stays `pending`**, and is tried again on each reconnect for
  two days, about as long as WhatsApp allows deleting for everyone. Sending the same
  feedback again also retries it.
- **Feedback is final once it has restored something**, so a strike can't be handed back
  twice. Until then it can be replaced or taken back.
- **A missed message is only recorded.** Warning someone afterwards would be a new
  action, not an undo.
- **Feedback is applied after the model's verdict, never shown to it beforehand**
  (`src/classifier/feedback-match.ts`). *Rejected: reviewed messages in the prompt.* With
  `llama3.2:3b`, showing all of them raised the wrong flags on 54 regression cases from 3
  to 10, and showing only those on the same subject still broke 3. *Also rejected:
  training*, which needs far more labels than one chat gives and ties the result to one
  model.
- **The same text again is decided in code**, ignoring case, accents and punctuation. One
  word alone never gets a message removed, because "nul" can answer anything.
- **Other wordings are compared one at a time** with up to four verdicts the operator
  corrected. A confirmed verdict says the model already gets that kind of message right.
  Clearing a flag takes one yes and adding one takes two, because a wrong removal is worse
  than a miss. Asking for a pick from a numbered list was unusable on a 3B model.
- **A failed comparison keeps the first verdict**, and is logged.
- **Feedback stays with its contact**, because what is fine from one person may not be
  from another.
- **Paraphrases stay weak on a small model.** `llama3.2:3b`, with the field order fix for
  Ollama, went from 7 to 9 out of 14 on subjects it was not tuned on, with no new
  wrong flags and half a second more per message. The 54 regression cases stayed at 50
  right. If all six reviewed messages there count as corrections, it is 48.
- **A comparison doesn't see the conversation**, so nothing is compared once the model has
  called a message banter.

## Web push alerts

Outage alerts first went to ntfy only, which means a second app and a secret topic
name. The app is installable and has a service worker, so it can now notify by itself
(`src/alerts/web-push.ts`, `web/src/lib/pushAlerts.ts`). ntfy stays, as a second,
independent route.

- **It is a switch per device, not a setting.** A subscription belongs to one browser,
  so the row reads its state from the browser and isn't in the settings list.
- **`web-push` signs and encrypts, `fetch` sends.** The encryption is not something to
  write by hand. Sending through `fetch` gives one deadline for the whole request.
- **The key pair is created on first use and never replaced.** Every subscription is
  bound to it. A failed read must not look like "no key yet", so the insert does
  nothing if a row exists, and unreadable keys are an error rather than a reason to
  make new ones.
- **Turning it on sends a test, and only a delivered test counts.** Otherwise a server
  that can't reach the push service would be found out during an outage.
- **The app sends its subscription again on every start.** That repairs a server whose
  database was reset, and a subscription the browser dropped. The choice is kept in
  the browser's storage apart from the subscription, so one that was turned off stays
  off.
- **Destinations that were missed are retried alone** (`src/alerts/notifier.ts`), with
  growing gaps for a day, until a newer notice replaces the old one. The outage monitor
  only retries when nobody was reached: repeating the whole notice would ring the
  devices that already have it.
- **Notices share one topic and tag.** A phone that was off gets the latest state only,
  and "connected again" replaces the outage. They wait up to a week for a phone.
- **An endpoint is a secret.** Whoever has it can address the device, so logs and
  errors name the push service's host only.
- **Any https endpoint is accepted.** A list of known push services would shut out less
  common browsers, and whoever can open the app can already set the ntfy URL.

*Rejected: putting this in the outage banner.* It is a one-time choice and belongs in
the settings; the banner is for the outage itself.

## Stronger models through an API, with the local one behind it

The local target is a small CPU-only machine, where `llama3.2:3b` is about the limit.
**LLM provider** can now name any OpenAI-compatible API instead (issue #118).

- **The API and Ollama each keep their own model.** One shared field held a name that only
  one of them knows, so switching provider broke every classification until it was edited.
- **The Ollama model stands in when the API fails** (`withFallback`), including when it
  answers without the JSON asked for. Free tiers are rate limited, and a failed
  classification lets the message through, so an outage would silently end moderation.
  It can be turned off, for a machine that can't run a local model. The API has a shorter
  timeout of its own, so a hanging provider doesn't hold a message for the 90 seconds
  local inference may need.
- **Backup API models are a plain ordered list** (`withModelChain`). A free plan caps each
  model, so one name alone runs out, and a router's automatic choice may be slow. The
  list lives in the app, not in the router, so that it works with any API. They share one
  time limit, so more backups never make a message wait longer.
- **The chain is edited as one list.** `LLM_MODEL` and `LLM_BACKUP_MODELS` stay two settings, so
  nothing has to migrate, but Settings shows them as one ordered list (`ModelChain`), picked from what
  the service offers. As a first model plus a comma-separated text, the recommended setup meant typing
  exact model names, on a phone. `POST /api/llm/model-chain` saves both at once: saved one by one,
  a failure halfway through a reorder would lose a model.
- **`auto` stays last when models are added**, because it always finds some model, and nothing after it
  would get a turn. It can still be moved by hand.
- **Ready-made lists guide whoever doesn't know the models** (`modelPresets.ts`). The picker first
  recommended nothing, because which models are good and free changes monthly. That left most people
  choosing between names that meant nothing to them. A preset is therefore a recipe of model families,
  filled with the newest version the person's own service offers, and hidden when fewer than two are
  known. It is copied into the list once: a later version never replaces a model on its own.
- **The notes on models say only what is known** (`modelGuide.ts`). `gpt-oss-120b` is the only API model
  measured on this app's messages. General rankings are no substitute: they put it far below models such
  as Gemini Flash. The other notes describe size and price, and no free limit is quoted, since those change.
  Model families that hung or never answered when tried (GLM, Gemma 4) are in no preset.
- **A list made by hand is kept when a preset is chosen**, on that device only, so trying one loses nothing.
- **A reply is judged on `flagged` alone.** Requiring every field of the schema would drop a
  strong model's verdict over an unused one and ask the weaker model instead. The
  reply must otherwise be that one object and nothing else: one found by searching the text
  could be a draft verdict, or words the contact wrote and the model quoted badly.
- **`WARNING_MODEL` is always an Ollama model.** An API writes warnings with its one model.
- **The model picker takes names it doesn't list.** `/models` can list hundreds, and leaves out
  names that work, such as FreeLLMAPI's `auto:smart`.
- **A named model is recommended over FreeLLMAPI's automatic choice.** On the author's server
  `auto:smart` took 40 seconds or more, or never answered. `gpt-oss-120b` took 0.9 s and got
  50 of 53 hard eval cases right, against 42 for `llama3.2:3b` at 7 s, with the same policy.
- **Moving the base URL to another server clears the API key**, or the next request would
  hand the key to that server.
- **`classifier:eval` never uses the fallback**, which would credit one model with
  another's answers. It counts missed violations apart from wrong flags, because they cost
  different things.

## Keeping the answer's fields in order on Ollama

The classifier's schema asks who a message is aimed at, and why, before `flagged`, so a small
model reaches its verdict through those questions. Recent Ollama versions
([ollama#18717](https://github.com/ollama/ollama/issues/18717), reported from 0.33.2 and seen
here on 0.40.25) have the model fill the fields in alphabetical order instead, which put
`flagged` second and the reasoning after it.

- **`ollamaFormat` numbers the field names on the way out** and removes the numbers from the
  reply, so the order holds whichever way a version of Ollama sorts. Only the Ollama client
  does this; an API gets the schema as written.
- **Free text is limited to 300 characters.** Nothing else stops a small model from explaining
  itself until the 90-second timeout, which loses the verdict and lets the message through.
- **Measured** with `classifier:eval` on 124 cases (`EVAL_HARD=1 EVAL_HELD_OUT=1`, a
  plain harassment policy, 4 CPU cores), `llama3.2:3b` went from 96 to 111 right: 10 to 4
  missed, 18 to 9 wrongly flagged, and a median of 7.1 s to 6.0 s.
- **It doesn't help every model.** `qwen3:4b` (4b-instruct-2507) went from 110 to 105 right,
  with 4 to 14 wrongly flagged, though 4 of its earlier replies had timed out. The prompt and
  its order were tuned on the default model, so measure again before changing it.

## Seeing what the classifier was sent

A wrong verdict only left the model's one-line reason, which is itself often wrong ("the
contact insulted the user" with no insult in sight). **Debug mode** keeps every model call
behind a verdict, shown from the message's row in Activity.

- **Recorded where the request leaves the app** (`onExchange` in the two LLM clients), not
  rebuilt from the prompt. The clients renumber the fields for Ollama, retry without
  features an API refuses and fall back to the local model, and any of these can explain an
  odd verdict. The API key travels in a header, so it is never part of a record.
- **Off by default, and only the last 500 messages are kept.** Each record repeats the
  policy and recent conversation. They stay in the local database, like the activity log.
- **A record that can't be saved is logged and skipped**, so debugging never gets in the way
  of acting on the verdict.
- **A message that repeats a corrected one word for word is settled in code**, after the
  model's verdict and without a second call. Only the reason in the activity log shows it.

## Showing which model judged a message

With an API, a local fallback and routers that pick a model themselves, two verdicts in a row
can come from very different models. Each verdict in Activity says where it came from.

- **The label only says what Settings doesn't.** A model named in Settings would repeat on
  every row, so its rows show the service: Ollama, FreeLLMAPI or API. The model is named when
  a router picked it (`auto`), and a fallback says so. The exact model, its provider and the
  API's error are one tap away.
- **Saved with the message** (`audit_log.judged_by`), not read from the current settings, which
  would relabel old verdicts after every change. Older messages have no label.
- **FreeLLMAPI is recognised by its `X-Routed-Via` header**, since its address says nothing. The
  header also names the provider it used.
- **It has its own column on desktop.** Under the action's badge, bare text sat against a pill
  with nothing to line up with. The column takes room from the message, so tables under
  1024 px use the phone's rows, which put the label beside the badge.

## The classifier knows the user's name

A plain "please, NAME" was read as being about a third party, because the prompt
spoke of "the user's name" without ever giving it.

- **The name comes from the WhatsApp profile**, or from the "Your name" setting
  (`USER_NAMES`, comma-separated) when contacts use other names or nicknames. With an
  API provider it is sent along with the messages.
- **The rule has two halves.** Told only that the name is the user, `llama3.2:3b`
  started flagging complaints made *to* the user about somebody else. The prompt
  therefore also says that a message can call the user by name and still be about
  someone else, and the name is repeated beside the message.
- **Measured on `llama3.2:3b`** over the 124 general cases, one run each: 23 wrong with
  a name and 25 without, of which 9 and 8 were wrong removals. Of the 18 cases that use
  a name, 3 are wrong either way, though not the same ones.

## Merging the numbers of one person

Someone with two numbers is two WhatsApp chats, so they had two rows, two strike counts
and a block that only covered half of them. Two contacts can be merged from the panel.

- **One contact stays the person, the other becomes one of their numbers**
  (`contact_links`). Strikes, calls, blocks, settings and messages move to the person, so
  the code that reads them needs no idea of merging. Each message keeps the number it came
  from (`audit_log.chat_id`), and that is where its removal, warning and undo go.
- **Only by hand.** The app points out contacts of the same name and never merges them
  itself: two people can share a name, and a merge blocks both.
- **A block covers every number.** If one is already blocked, merging blocks the other
  first, and gives up when WhatsApp refuses. When only some numbers could be blocked, the
  person counts as blocked, or nothing would ever unblock those. An unblock must reach
  every number, or it is tried again. Unblocking one number from the phone leaves the
  block in place until none is on WhatsApp's list.
- **Strikes add up, the person's settings win.** Moderation is on if it was on for either,
  and both contexts are kept.
- **Separating gives a number its messages and the strikes they earned.** It starts with a
  copy of the person's settings and running block. Past blocks and unanswered calls don't
  say which number they came from, so they stay with the person.
- **Work in flight is refiled.** Classifying takes seconds, and a merge can happen
  meanwhile, so what a burst or a call recorded is moved afterwards if its number changed
  hands.

## Settings and contact pages for a first-time user

Settings listed all of its 43 entries at once, durations in milliseconds, and the contact
page led with counters. Both made sense to whoever built them.

- **Each subject has two levels.** `settingsLayout.ts` puts the settings a new user may
  want first in their section, and the rest under that section's own "More options". One
  Advanced part for everything came first, and was a pile of unrelated leftovers. A
  setting the file doesn't know gets a last section of its own, so adding one on the
  server never hides it.
- **Settings without effect are left out**: the API's own while messages are checked
  locally, and the growing-block ones while blocks don't grow. The block length shown is
  the one that applies.
- **A closed second level still speaks up** when a model chosen inside it isn't
  installed. A paused contact is flagged on its moderation switch, since pausing moved
  to Advanced: next to the switch, two ways to stop moderating looked like one too many.
- **Durations are an amount and a unit**, still stored in milliseconds. Choosing another
  unit only shows the same length differently, because settings save as they change and
  going from 24 hours to days would otherwise save a 24-day block on the way.
- **A second level grows the card it is on**, so what opens reads as part of it. Closing it
  moves the scroll position along with the height (`useDisclosure.ts`): left to the
  browser, a page scrolled far down is cut short in a single frame.

## Showing strikes

Strikes were rows of dots behind a message or a phone icon, both in the list and on the
contact page. Reading one took knowing what each icon stood for, what the empty dots
meant, and which of two groups mattered.

- **Words first.** A list row says "2 of 3 strikes". The mark beside it is a dial that
  fills up inside the same circle as the blocked sign, so a contact goes from one to the
  other. A segmented ring came first and looked like a loading spinner at that size.
- **The list shows one counter**, the one with the fewest strikes left before a block, and
  names it when it is calls. Both are on the contact page, with what will lead to a block
  spelled out. The text darkens when the next strike blocks.
- **No strikes on a blocked row.** The block is what they led to.
- **No limit where there is none.** With automatic blocking off for a contact, or past the
  limit, strikes are only counted ("4 strikes").
- **Settings draws the same marks** under the two strike limits, one per strike up to the
  block. It also settles whether the third strike or the one after it blocks.

## Contact rules that the model actually follows

Suggested rules kept failing their own test. Replayed on a small local model, the main
cause was our own prompt: it said a message not aimed at the user is never flagged, and
its examples let people ask for help. A contact's rule about a topic or a third person
said the opposite, and lost, even when the model's reason quoted it.

- **A contact's rule comes first, and is asked about before the verdict.** The answer
  names what the message says, then what the contact's rules say about it, and only
  then the target and the flag. Saying so in the prompt alone was not enough.
- **A local model's flag that rests on those rules is checked by short questions of its
  own**, with and without the conversation. Once the rules came first, `llama3.2:3b` found
  one in almost any message and flagged small talk. Asked about the rules alone, it rarely
  does. When the check disagrees, the message is judged once more without the rules
  coming first, since the policy may still forbid it.
- **An API model is not checked.** `qwen3.8-27b` made no such mistake, and followed contact
  rules under the old prompt too: the contradiction only misled the small model.
- **The history holds messages only, with their age.** Calls could fill eight of its ten
  lines. The age is one line above the messages it covers, not a label on each.
- **Who the contact is has its own field.** Written among the rules, background such as
  "my former landlord" was read as something to flag or allow. It goes with every
  message, so it is kept short.
- **A rule test uses one model from start to finish.** Behind a router, one test was
  judged by six models and compared their opinions rather than the rules. The model that
  answers first is asked for by name afterwards, and never replaced. When it stops
  answering, the rest is reported as not checked.
