'use client'

import * as React from 'react'
import {
  Activity,
  BookOpen,
  ChevronDown,
  ShieldCheck,
  Terminal,
  Database,
  Clock,
  Users,
  Zap,
} from 'lucide-react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

// ─── Code block helper ───────────────────────────────────────────────────────

function Code({ children, lang }: { children: React.ReactNode; lang?: string }) {
  return (
    <div className="bg-muted/80 relative overflow-x-auto rounded-md">
      {lang ? (
        <span className="text-muted-foreground absolute top-1.5 right-2 font-mono text-[10px] uppercase tracking-wide">
          {lang}
        </span>
      ) : null}
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code className="font-mono">{children}</code>
      </pre>
    </div>
  )
}

function InlineCode({ children }: { children: React.ReactNode }) {
  return (
    <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
      {children}
    </code>
  )
}

function SectionTitle({
  icon: Icon,
  children,
}: {
  icon: React.ElementType
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
      <span className="text-sm font-semibold">{children}</span>
    </div>
  )
}

// ─── Main component ──────────────────────────────────────────────────────────

export function OperationalReference() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="size-4 text-emerald-600 dark:text-emerald-400" />
          FreeRADIUS Operational Reference
        </CardTitle>
        <CardDescription>
          How the app&apos;s database tables map to FreeRADIUS configuration, and
          the operational steps needed to make the attributes you configure here
          actually take effect on the RADIUS server.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple" className="w-full">
          {/* ─── Clients: nas table vs clients.conf ─────────────────────── */}
          <AccordionItem value="clients">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Database}>
                Client authorization: <InlineCode>nas</InlineCode> SQL table vs{' '}
                <InlineCode>clients.conf</InlineCode>
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                FreeRADIUS only accepts packets from known clients. There are
                two ways to define clients:
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="bg-muted/40 rounded-lg p-3">
                  <p className="mb-1 font-medium">
                    <InlineCode>clients.conf</InlineCode> (file-based)
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Read once at startup. Editing it requires restarting{' '}
                    <InlineCode>radiusd</InlineCode> (or sending SIGHUP on
                    versions that support client reload).
                  </p>
                </div>
                <div className="bg-emerald-500/10 rounded-lg p-3">
                  <p className="mb-1 font-medium">
                    <InlineCode>nas</InlineCode> SQL table{' '}
                    <Badge className="ml-1 border-transparent bg-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300">
                      what this app uses
                    </Badge>
                  </p>
                  <p className="text-muted-foreground text-xs">
                    Queried dynamically — adding a row takes effect immediately,
                    no restart. This is what the NAS Devices card above manages.
                  </p>
                </div>
              </div>
              <p className="text-muted-foreground">
                To enable SQL-based client reading, ensure your{' '}
                <InlineCode>raddb/mods-enabled/sql</InlineCode> has:
              </p>
              <Code lang="sql module">{`# raddb/mods-enabled/sql
sql {
    # ... driver/connection config ...

    # Read client definitions from the 'nas' table
    read_clients = yes

    # Table name (default is 'nas')
    client_table = "nas"
}`}</Code>
              <p className="text-muted-foreground">
                Unknown clients (not in <InlineCode>clients.conf</InlineCode> or
                the <InlineCode>nas</InlineCode> table) are{' '}
                <strong>silently dropped</strong> — no response, no reject.
                This is deliberate: attackers probing the RADIUS port get zero
                feedback.
              </p>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Testing with radclient ─────────────────────────────────── */}
          <AccordionItem value="radclient">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Terminal}>
                Testing with <InlineCode>radclient</InlineCode>
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                Use <InlineCode>radclient</InlineCode> (ships with FreeRADIUS)
                to test authentication and accounting from the command line.
              </p>
              <p className="font-medium">Status-Server (client reachability test):</p>
              <Code lang="bash">{`# Test that the server accepts the NAS as a client
echo "Message-Authenticator = 0x00" | \
  radclient -x 127.0.0.1:1812 status "testing123"

# Expected: rad_recv Access-Accept (or Status-Server response)
# If you see "Ignoring request from unknown client" — the NAS IP
# isn't in the nas table or clients.conf`}</Code>
              <p className="font-medium">Access-Request (voucher login test):</p>
              <Code lang="bash">{`# Test a voucher login (replace CODE and PASSWORD)
echo 'User-Name = "ABCD-1234"
      Cleartext-Password = "thePassword"
      NAS-IP-Address = 10.10.0.1
      NAS-Port = 0' | \
  radclient -x 127.0.0.1:1812 auth "testing123"

# Expected: Access-Accept with Session-Timeout, Mikrotik-Total-Limit, etc.`}</Code>
              <p className="font-medium">Accounting-Stop (records session time):</p>
              <Code lang="bash">{`# Tell the server the session ended (updates radacct)
echo 'User-Name = "ABCD-1234"
      Acct-Status-Type = Stop
      Acct-Session-Id = "test-session-1"
      Acct-Session-Time = 300
      NAS-IP-Address = 10.10.0.1' | \
  radclient -x 127.0.0.2:1813 acct "testing123"`}</Code>
              <p className="text-muted-foreground text-xs">
                Port 1812 = authentication, port 1813 = accounting. The{' '}
                <InlineCode>testing123</InlineCode> is the shared secret — match
                what&apos;s in your <InlineCode>nas</InlineCode> table.
              </p>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Blast-RADIUS security ──────────────────────────────────── */}
          <AccordionItem value="blast-radius">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={ShieldCheck}>
                Blast-RADIUS (CVE-2024-3596) mitigation
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                The Blast-RADIUS vulnerability allows man-in-the-middle
                attackers to forge Access-Accept packets by exploiting the lack
                of Message-Authenticator in legacy RADIUS. Mitigation:
              </p>
              <ol className="text-muted-foreground list-decimal space-y-1 pl-5">
                <li>
                  Set <InlineCode>require_message_authenticator = yes</InlineCode>{' '}
                  on every client in the <InlineCode>nas</InlineCode> table (or{' '}
                  <InlineCode>clients.conf</InlineCode>). This app defaults it ON
                  for new NAS devices.
                </li>
                <li>
                  Run FreeRADIUS 3.2.5+ or 3.0.27+ (patched versions that also
                  require Message-Authenticator by default for new clients).
                </li>
                <li>
                  If a NAS device doesn&apos;t support Message-Authenticator,
                  upgrade its firmware. Disabling the requirement is a temporary
                  workaround only — the device is vulnerable on the network
                  path between it and the RADIUS server.
                </li>
              </ol>
              <p className="text-muted-foreground">
                The NAS Devices table above shows a{' '}
                <Badge className="border-transparent bg-amber-500/15 text-xs text-amber-700 dark:text-amber-400">
                  <ShieldCheck className="size-3" /> off
                </Badge>{' '}
                badge for any device where this is disabled — treat those as
                security debt to remediate.
              </p>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Sqlcounter (prepaid billing) ───────────────────────────── */}
          <AccordionItem value="sqlcounter">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Clock}>
                Prepaid billing with <InlineCode>rlm_sqlcounter</InlineCode>
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                The app provisions per-session limits (Session-Timeout) and
                calendar expiry (Expiration) as static values. For{' '}
                <strong>cumulative</strong> caps — &ldquo;1 hour per day&rdquo;,
                &ldquo;10 hours per week&rdquo;, &ldquo;5GB total&rdquo; — you
                need FreeRADIUS&apos;s <InlineCode>rlm_sqlcounter</InlineCode>{' '}
                module, which sums <InlineCode>radacct</InlineCode> history at
                auth time and adjusts Session-Timeout down to the remaining
                allowance.
              </p>

              <p className="font-medium">Step 1: Enable the counter instances</p>
              <Code lang="bash">{`# Enable the sqlcounter module
cd /etc/raddb/mods-enabled
ln -s ../mods-available/sqlcounter

# The default config defines 4 counter instances:
#   daily    — resets every 24h (Max-Daily-Session)
#   weekly   — resets every 7 days (Max-Weekly-Session)
#   monthly  — resets every 30 days (Max-Monthly-Session)
#   noreset  — never resets (Max-All-Session, for lifetime caps)`}</Code>

              <p className="font-medium">Step 2: Reference in the post-auth section</p>
              <Code lang="unlang">{`# raddb/sites-enabled/default → post-auth section
post-auth {
    # ... existing reply logic ...

    # Apply daily/weekly/monthly counters — these check the
    # Max-*-Session check attributes on the user/group and
    # sum radacct usage to calculate remaining time.
    sqlcounter.daily
    sqlcounter.weekly
    sqlcounter.monthly
    sqlcounter.noreset
}`}</Code>

              <p className="font-medium">Step 3: Add the check attribute to a plan</p>
              <p className="text-muted-foreground">
                In the RADIUS Group Attributes card above, add a{' '}
                <strong>check</strong> attribute to the plan&apos;s group:
              </p>
              <div className="bg-muted/40 rounded-lg p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Type: <InlineCode>Check</InlineCode>
                  </span>
                  <span>
                    Group: <InlineCode>kampala-wifi-1-day</InlineCode>
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <InlineCode>Max-Daily-Session</InlineCode>
                  <InlineCode>:=</InlineCode>
                  <InlineCode>3600</InlineCode>
                  <span className="text-muted-foreground">(1 hour/day)</span>
                </div>
              </div>
              <p className="text-muted-foreground">
                When a user on this plan authenticates, the{' '}
                <InlineCode>daily</InlineCode> counter sums their{' '}
                <InlineCode>acctSessionTime</InlineCode> from{' '}
                <InlineCode>radacct</InlineCode> for the last 24h. If they&apos;ve
                used 600s, Session-Timeout is set to{' '}
                <InlineCode>3000</InlineCode> (3600 - 600), not the static plan
                value. If they&apos;ve used ≥3600s, auth is rejected.
              </p>

              <div className="bg-amber-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>Note:</strong> The counter only works if FreeRADIUS is
                  receiving Accounting-Start/Interim/Stop packets (which update{' '}
                  <InlineCode>radacct</InlineCode>). If accounting isn&apos;t
                  configured on the NAS, the counter has no data to sum and the
                  cumulative cap is effectively a no-op. Verify with{' '}
                  <InlineCode>radclient</InlineCode> Accounting-Stop tests (see
                  above).
                </p>
              </div>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Simultaneous-Use (anti-voucher-sharing) ────────────────── */}
          <AccordionItem value="simultaneous-use">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Users}>
                Simultaneous-Use: preventing voucher sharing
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                <InlineCode>Simultaneous-Use := N</InlineCode> is a check
                attribute that limits how many concurrent sessions a user can
                have. FreeRADIUS enforces it via{' '}
                <InlineCode>rlm_checkrad</InlineCode>, which queries{' '}
                <InlineCode>radacct</InlineCode> for open sessions (where{' '}
                <InlineCode>acctStopTime IS NULL</InlineCode>) at auth time. If
                the count ≥ the limit, auth is rejected.
              </p>
              <div className="bg-emerald-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>This app manages it for you:</strong> the plan
                  creation form has a &ldquo;Max concurrent sessions&rdquo;
                  field (default 1). Setting it writes a{' '}
                  <InlineCode>Simultaneous-Use</InlineCode> check attribute to
                  the plan&apos;s <InlineCode>radgroupcheck</InlineCode> row.
                  Setting it to 0 removes the attribute (unlimited sessions).
                </p>
              </div>

              <p className="font-medium">Prerequisite: enable rlm_checkrad</p>
              <Code lang="unlang">{`# raddb/sites-enabled/default → post-auth section
post-auth {
    # ... existing reply logic ...

    # Enforce Simultaneous-Use by checking radacct for open sessions
    checkrad
}`}</Code>
              <p className="text-muted-foreground">
                Without <InlineCode>checkrad</InlineCode> in post-auth, the{' '}
                <InlineCode>Simultaneous-Use</InlineCode> attribute is stored
                but never enforced — FreeRADIUS accepts the second login
                because nothing checks for open sessions.
              </p>

              <p className="font-medium">How it works (per the exercise flow):</p>
              <ol className="text-muted-foreground list-decimal space-y-1 pl-5">
                <li>
                  User logs in (Access-Request) → FreeRADIUS checks{' '}
                  <InlineCode>radacct</InlineCode> for open sessions with this
                  username. Count = 0, so Access-Accept.
                </li>
                <li>
                  NAS sends Accounting-Start → <InlineCode>radacct</InlineCode>{' '}
                  row created with <InlineCode>acctStopTime IS NULL</InlineCode>.
                </li>
                <li>
                  Same voucher tries a second login → FreeRADIUS counts open
                  sessions = 1 ≥ limit → Access-Reject.
                </li>
                <li>
                  First session ends → NAS sends Accounting-Stop →{' '}
                  <InlineCode>acctStopTime</InlineCode> set. Session no longer
                  &ldquo;open&rdquo;.
                </li>
                <li>
                  Same voucher tries again → open sessions = 0 &lt; limit →
                  Access-Accept. ✓
                </li>
              </ol>

              <div className="bg-amber-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>Caveat:</strong>{' '}
                  <InlineCode>rlm_checkrad</InlineCode> needs accurate
                  accounting data. If the NAS crashes without sending
                  Accounting-Stop, the session stays &ldquo;open&rdquo; in{' '}
                  <InlineCode>radacct</InlineCode> and the user is locked out
                  until the session times out (configure{' '}
                  <InlineCode>Session-Timeout</InlineCode> as a backstop) or an
                  admin manually closes the stale{' '}
                  <InlineCode>radacct</InlineCode> row. Some deployments use{' '}
                  <InlineCode>rlm_sql</InlineCode>&apos;s{' '}
                  <InlineCode>sql_session_nas</InlineCode> or interim-update
                  timeouts to detect stale sessions.
                </p>
              </div>
            </AccordionContent>
          </AccordionItem>

          {/* ─── AAA query optimization ─────────────────────────────────── */}
          <AccordionItem value="aaa-optimization">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Zap}>
                AAA query optimization: preconditions
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                A common performance problem: every Access-Request triggers a
                SQL query, even for packet types that don&apos;t need user
                lookups (Status-Server, Accounting, CoA). At scale, this
                overloads the database. The fix is{' '}
                <strong>preconditions</strong> — unlang{' '}
                <InlineCode>if</InlineCode> conditions that gate the SQL module
                call so queries only run when needed.
              </p>

              <p className="font-medium">Before (every packet hits the DB):</p>
              <Code lang="unlang">{`authorize {
    sql          # ← runs on EVERY packet, including accounting
    files
    # ... rest ...
}`}</Code>

              <p className="font-medium">After (only query for real auth):</p>
              <Code lang="unlang">{`authorize {
    # Skip SQL for non-auth packets (Status-Server, CoA, etc.)
    if (request:Packet-Type == Access-Request) {
        sql
    }
    files
    # ... rest ...
}`}</Code>

              <p className="font-medium">Other optimization patterns:</p>
              <div className="space-y-2">
                <div>
                  <p className="text-xs font-medium">Skip files module for accounting:</p>
                  <Code lang="unlang">{`accounting {
    # The 'users' file is for auth — don't parse it for accounting
    if (request:Packet-Type != Access-Request) {
        sql      # accounting writes go to radacct
    }
}`}</Code>
                </div>
                <div>
                  <p className="text-xs font-medium">Skip group lookup if user not found:</p>
                  <Code lang="unlang">{`authorize {
    sql
    # Only look up groups if the user exists
    if (ok) {
        sql_group   # queries radusergroup only when radcheck matched
    }
}`}</Code>
                </div>
                <div>
                  <p className="text-xs font-medium">Cache hot lookups:</p>
                  <Code lang="unlang">{`# Use rlm_cache for plan/group lookups that change rarely
authorize {
    cache_plan    # check cache first
    if (notfound) {
        sql       # cache miss → query DB
        cache_plan # populate cache
    }
}`}</Code>
                </div>
              </div>

              <div className="bg-emerald-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>Case study result:</strong> adding preconditions to
                  gate SQL queries reduced database load by a factor of{' '}
                  <strong>400×</strong> — the customer kept their existing
                  hardware instead of an expensive upgrade. The key insight:
                  most RADIUS deployments process far more accounting packets
                  than auth packets, and accounting doesn&apos;t need the user
                  lookup that auth does.
                </p>
              </div>

              <p className="text-muted-foreground">
                To identify unnecessary queries in your setup, run FreeRADIUS in
                debug mode (<InlineCode>radiusd -X</InlineCode>) and watch for{' '}
                <InlineCode>rlm_sql</InlineCode> queries on non-auth packets.
                Each query has a measurable cost at scale.
              </p>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Prepaid credit (stored procedure) ──────────────────────── */}
          <AccordionItem value="prepaid-credit">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Database}>
                Prepaid credit: stored procedure billing
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                The app provisions a{' '}
                <InlineCode>UserCredit</InlineCode> row in the shared RADIUS DB
                when each voucher is minted. The row tracks{' '}
                <InlineCode>creditSeconds</InlineCode> — the remaining prepaid
                time. At auth time, a stored procedure atomically deducts from
                this balance; on Accounting-Stop, unused time is refunded. This
                is the &ldquo;credit amount&rdquo; data store pattern —
                race-free prepaid billing.
              </p>

              <div className="bg-emerald-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>This app manages it for you:</strong> the Prepaid
                  Credits card (in the Vouchers tab) shows every voucher&apos;s
                  balance. The admin can top up or deduct manually. The{' '}
                  <InlineCode>/api/credits/deduct</InlineCode> endpoint
                  simulates the stored procedure for testing.
                </p>
              </div>

              <p className="font-medium">
                Production setup (MySQL/Postgres) — Step 1: Create the table
              </p>
              <Code lang="sql">{`-- The UserCredit table (created by the app's Prisma schema).
-- In production, add this to the same MySQL/Postgres DB that FreeRADIUS
-- reads radcheck/radacct from.
CREATE TABLE user_credit (
  id            VARCHAR(255) PRIMARY KEY,
  tenant_id     VARCHAR(255) NOT NULL,
  username      VARCHAR(64)  NOT NULL,
  credit_seconds INT         NOT NULL DEFAULT 0,
  total_granted INT          NOT NULL DEFAULT 0,
  total_used    INT          NOT NULL DEFAULT 0,
  last_granted_at  TIMESTAMP NULL,
  last_used_at     TIMESTAMP NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tenant_username (tenant_id, username),
  INDEX idx_tenant (tenant_id)
);`}</Code>

              <p className="font-medium">
                Step 2: Create the stored procedure
              </p>
              <Code lang="sql">{`-- Called by rlm_sql at auth time. Atomically grants
-- MIN(credit_seconds, requested_seconds) and deducts it.
DELIMITER //
CREATE PROCEDURE deduct_credit(
  IN p_username VARCHAR(64),
  IN p_requested INT,
  OUT p_granted INT
)
BEGIN
  DECLARE v_balance INT;

  SELECT credit_seconds INTO v_balance
  FROM user_credit
  WHERE username = p_username
  FOR UPDATE;  -- row lock prevents race condition

  SET p_granted = LEAST(v_balance, p_requested);

  IF p_granted > 0 THEN
    UPDATE user_credit
    SET credit_seconds = credit_seconds - p_granted,
        total_used = total_used + p_granted,
        last_used_at = NOW()
    WHERE username = p_username;
  END IF;

  COMMIT;
END //
DELIMITER ;`}</Code>

              <p className="font-medium">
                Step 3: Refund procedure (called on Accounting-Stop)
              </p>
              <Code lang="sql">{`-- Credits back unused time when a session ends early.
-- Called by rlm_sql in the accounting section.
DELIMITER //
CREATE PROCEDURE refund_credit(
  IN p_username VARCHAR(64),
  IN p_refund INT
)
BEGIN
  UPDATE user_credit
  SET credit_seconds = credit_seconds + p_refund,
      total_used = total_used - p_refund,
      last_granted_at = NOW()
  WHERE username = p_username;
  COMMIT;
END //
DELIMITER ;`}</Code>

              <p className="font-medium">
                Step 4: FreeRADIUS config — call the procedure at auth
              </p>
              <Code lang="unlang">{`# raddb/mods-config/sql/main/mysql/queries.conf
# Override the authorize section to call the stored procedure:

authorize_check_query = "CALL deduct_credit('%{SQL-User-Name}', %{Session-Timeout}, @granted); SELECT @granted AS Session-Timeout"

# raddb/sites-enabled/default → accounting section
# Refund unused time on Accounting-Stop:
accounting {
  if (request:Acct-Status-Type == "Stop") {
    # refund = granted - actual_session_time
    sql
    "%sql(CALL refund_credit('%{User-Name}', GREATEST(0, %{Session-Timeout} - %{Acct-Session-Time})))"
  }
}`}</Code>

              <div className="bg-amber-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>Why this is better than sqlcounter:</strong> the{' '}
                  <InlineCode>sqlcounter</InlineCode> approach sums{' '}
                  <InlineCode>radacct</InlineCode> after the fact — two
                  simultaneous logins can both see the same balance and
                  over-consume. The stored procedure uses{' '}
                  <InlineCode>FOR UPDATE</InlineCode> row locking, so the second
                  login sees the already-deducted balance. Atomic, no race.
                </p>
              </div>

              <p className="text-muted-foreground">
                <strong>Sandbox limitation:</strong> SQLite doesn&apos;t support
                stored procedures, so the deduction can&apos;t actually run at
                auth time here. The{' '}
                <InlineCode>/api/credits/deduct</InlineCode> endpoint simulates
                the procedure logic in JS for testing. In production with
                MySQL/Postgres, FreeRADIUS calls the procedure directly — no app
                involvement in the auth path.
              </p>
            </AccordionContent>
          </AccordionItem>

          {/* ─── xlat (dynamic attributes) ──────────────────────────────── */}
          <AccordionItem value="xlat">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Zap}>
                Dynamic attributes with <InlineCode>xlat</InlineCode>
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                Attribute values stored in{' '}
                <InlineCode>radgroupreply</InlineCode> aren&apos;t limited to
                static strings. FreeRADIUS&apos;s{' '}
                <InlineCode>xlat</InlineCode> engine expands expressions at auth
                time:
              </p>
              <div className="space-y-2">
                <div>
                  <p className="text-xs font-medium">Math expressions:</p>
                  <Code>{`Session-Timeout = "%{60 * 60}"        →  3600
Session-Timeout = "%{60 * %exec(/usr/bin/id -u)}"  →  nested`}</Code>
                </div>
                <div>
                  <p className="text-xs font-medium">External programs:</p>
                  <Code>{`Mikrotik-Rate-Limit = "%exec('/usr/bin/get-tier.sh', '%{User-Name}')"
Reply-Message = "%exec('/usr/bin/greeting.sh', '%{User-Name}')"`}</Code>
                </div>
                <div>
                  <p className="text-xs font-medium">SQL queries:</p>
                  <Code>{`Reply-Message = "%sql('SELECT plan_name FROM plans WHERE radius_group = %{Group}')"`}</Code>
                </div>
              </div>
              <div className="bg-amber-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>Security:</strong>{' '}
                  <InlineCode>%exec()</InlineCode> runs shell commands as the
                  FreeRADIUS user. Prefer <InlineCode>%sql()</InlineCode> or{' '}
                  <InlineCode>%ldap()</InlineCode> for database lookups
                  (parameterized, no shell). If you must use{' '}
                  <InlineCode>%exec</InlineCode>, never pass untrusted input
                  (like <InlineCode>%{`{User-Name}`}</InlineCode>) without
                  sanitization, and run FreeRADIUS as a low-privilege user.
                </p>
              </div>
              <p className="text-muted-foreground">
                You can store xlat expressions in any reply attribute via the
                RADIUS Group Attributes card above — just type the{' '}
                <InlineCode>%{`{...}`}</InlineCode> or{' '}
                <InlineCode>%exec(...)</InlineCode> string as the value.
                FreeRADIUS expands it at auth time.
              </p>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Monitoring & status server ─────────────────────────────── */}
          <AccordionItem value="monitoring">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Activity}>
                Monitoring &amp; the status virtual server
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">
                FreeRADIUS exposes real-time runtime statistics via a{' '}
                <strong>status virtual server</strong> on port 18121. Query it
                with <InlineCode>radclient</InlineCode> using a bitmask to select
                what you want: auth counts, accounting counts, queue lengths,
                thread state, per-client breakdowns.
              </p>

              <div className="bg-emerald-500/10 rounded-lg p-3">
                <p className="text-xs">
                  <strong>This app:</strong> the System Health card on the
                  Overview tab shows derived metrics (active sessions, voucher
                  health, revenue pulse, table sizes) computed from the billing +
                  RADIUS data stores. In production with FreeRADIUS running, the
                  status server would supplement these with live runtime
                  counters (access requests, accepts, rejects, queue lengths).
                </p>
              </div>

              <p className="font-medium">Step 1: Enable the status virtual server</p>
              <Code lang="bash">{`# Enable the status site
cd /etc/raddb/sites-enabled
ln -s ../sites-available/status

# Ensure status_server is enabled in radiusd.conf
# status_server = yes  (usually the default)

# Edit sites-enabled/status to change the secret from "adminsecret"
# to something secure. Also restrict the listening IP if needed.

# Restart FreeRADIUS
systemctl restart radiusd`}</Code>

              <p className="font-medium">
                Step 2: Query with radclient
              </p>
              <Code lang="bash">{`# Global auth + accounting stats (bitmask 0x03 = 1 + 2)
echo 'FreeRADIUS-Statistics-Type = 3
Message-Authenticator = 0x00' | \\
  radclient -x localhost:18121 status adminsecret

# Internal server stats (queue lengths, threads) — 0x10
echo 'FreeRADIUS-Statistics-Type = 0x10
Message-Authenticator = 0x00' | \\
  radclient -x localhost:18121 status adminsecret

# Everything (auth + acct + proxy + internal) — "All" = 0x1f
echo 'FreeRADIUS-Statistics-Type = All
Message-Authenticator = 0x00' | \\
  radclient -x localhost:18121 status adminsecret`}</Code>

              <p className="font-medium">Statistics bitmask reference</p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="pb-1 pr-3 font-medium">Name</th>
                      <th className="pb-1 pr-3 font-medium">Hex</th>
                      <th className="pb-1 pr-3 font-medium">Dec</th>
                      <th className="pb-1 font-medium">What it returns</th>
                    </tr>
                  </thead>
                  <tbody className="align-top">
                    {[
                      ['Authentication', '0x01', '1', 'Access requests, accepts, rejects, challenges'],
                      ['Accounting', '0x02', '2', 'Accounting requests, responses, duplicates'],
                      ['Proxy Auth', '0x04', '4', 'Proxied authentication requests'],
                      ['Proxy Accounting', '0x08', '8', 'Proxied accounting requests'],
                      ['Internal', '0x10', '16', 'Queue lengths, thread state, PPS'],
                      ['Client', '0x20', '32', 'Per-client stats (requires Stats-Client-IP-Address)'],
                      ['Server', '0x40', '64', 'Per-listen-socket stats'],
                      ['Home Server', '0x80', '128', 'Per-proxy-home-server stats'],
                    ].map(([name, hex, dec, desc]) => (
                      <tr key={name} className="border-b last:border-0">
                        <td className="py-1.5 pr-3 font-medium">{name}</td>
                        <td className="py-1.5 pr-3 font-mono">{hex}</td>
                        <td className="py-1.5 pr-3 font-mono">{dec}</td>
                        <td className="py-1.5 text-muted-foreground">{desc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-muted-foreground text-xs">
                Combine values by adding them: <InlineCode>0x03</InlineCode> = auth +
                accounting. <InlineCode>All</InlineCode> (0x1f) covers auth + acct +
                proxy + internal. Per-client stats need{' '}
                <InlineCode>FreeRADIUS-Stats-Client-IP-Address</InlineCode> and{' '}
                <InlineCode>0x2f</InlineCode> (auth + acct + client).
              </p>

              <p className="font-medium">Example response (auth stats)</p>
              <Code lang="radius">{`Received Access-Accept Id 90 from 127.0.0.1 to 127.0.0.1 length 152
    FreeRADIUS-Total-Access-Requests = 133
    FreeRADIUS-Total-Access-Accepts = 114
    FreeRADIUS-Total-Access-Rejects = 13
    FreeRADIUS-Total-Access-Challenges = 0
    FreeRADIUS-Total-Auth-Responses = 127
    FreeRADIUS-Total-Auth-Dropped-Requests = 0
    FreeRADIUS-Total-Auth-Invalid-Requests = 0`}</Code>
              <p className="text-muted-foreground text-xs">
                These are <strong>runtime counters</strong> — they reset when{' '}
                <InlineCode>radiusd</InlineCode> restarts. For long-term trend
                analysis, poll the status server periodically and store the
                deltas in a time-series database (Prometheus, InfluxDB, etc.).
                A spike in <InlineCode>Dropped-Requests</InlineCode> or{' '}
                <InlineCode>Invalid-Requests</InlineCode> is an early warning
                of overload or misconfiguration.
              </p>

              <p className="font-medium">Logging integration</p>
              <p className="text-muted-foreground">
                Beyond the status server, FreeRADIUS offers multiple logging
                paths for long-term analysis:
              </p>
              <ul className="text-muted-foreground list-disc space-y-1 pl-5">
                <li>
                  <InlineCode>rlm_linelog</InlineCode> — custom line-based logs
                  (CSV, JSON, etc.) for integration with log management systems
                </li>
                <li>
                  <InlineCode>rlm_detail</InlineCode> — raw RADIUS packet dumps
                  for debugging
                </li>
                <li>
                  <InlineCode>rlm_sql</InlineCode> — write entries directly to
                  SQL (the <InlineCode>radacct</InlineCode> +{' '}
                  <InlineCode>radpostauth</InlineCode> tables this app reads)
                </li>
                <li>
                  <strong>Syslog</strong> — forward to a central log server
                  (rsyslog, Elasticsearch, Graylog) for aggregation
                </li>
              </ul>
            </AccordionContent>
          </AccordionItem>

          {/* ─── Schema reference ───────────────────────────────────────── */}
          <AccordionItem value="schema">
            <AccordionTrigger className="hover:no-underline">
              <SectionTitle icon={Database}>
                Schema reference: what tables the app manages
              </SectionTitle>
            </AccordionTrigger>
            <AccordionContent className="space-y-3 text-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left">
                      <th className="pb-1 pr-3 font-medium">Table</th>
                      <th className="pb-1 pr-3 font-medium">Scope</th>
                      <th className="pb-1 font-medium">Purpose</th>
                    </tr>
                  </thead>
                  <tbody className="align-top">
                    {[
                      ['radcheck', 'Shared (RADIUS DB)', 'Per-user check + reply attributes (Cleartext-Password, Expiration)'],
                      ['radusergroup', 'Shared (RADIUS DB)', 'Maps usernames to RADIUS groups (voucher → plan group)'],
                      ['radgroupreply', 'Shared (RADIUS DB)', 'Group-level reply attributes (Session-Timeout, Mikrotik-Total-Limit)'],
                      ['radgroupcheck', 'Shared (RADIUS DB)', 'Group-level check attributes (Max-Daily-Session, Expiration)'],
                      ['radacct', 'Shared (RADIUS DB)', 'Accounting records — session start/stop, bytes in/out, session time'],
                      ['nas', 'Shared (RADIUS DB)', 'Client definitions — what radiusd reads to accept Access-Requests'],
                      ['Tenant, NasIp, TenantUser', 'Shared (registry)', 'Multi-tenant registry + operator accounts'],
                      ['Plan, Order, Payment', 'Per-tenant SQLite', 'Hotspot billing — plans, orders, voucher payments'],
                    ].map(([table, scope, purpose]) => (
                      <tr key={table} className="border-b last:border-0">
                        <td className="py-1.5 pr-3">
                          <InlineCode>{table}</InlineCode>
                        </td>
                        <td className="py-1.5 pr-3">
                          <span className="text-muted-foreground">{scope}</span>
                        </td>
                        <td className="py-1.5">
                          <span className="text-muted-foreground">{purpose}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-muted-foreground text-xs">
                The <strong>shared RADIUS tables</strong> carry a{' '}
                <InlineCode>tenantId</InlineCode> column (added by this app) so
                reporting queries can attribute rows to tenants. FreeRADIUS&apos;s
                default queries use explicit column lists and ignore the extra
                column — no FreeRADIUS config change required.
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  )
}
