import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LINEUP_ACTIVE_POLL_MS,
  LINEUP_ERROR_POLL_MS,
  ONBOARDING_POLL_MS,
  lineupGenerationActive,
  nextLineupPollDelay,
  nextOnboardingPollDelay,
  onboardingSetupNeedsPolling,
} from "../lib/lineup/job-poll";

test("finished lineup jobs stop polling while pending or running jobs keep updating", () => {
  assert.equal(lineupGenerationActive([]), false);
  assert.equal(lineupGenerationActive([{ status: "completed" }, { status: "failed" }]), false);
  assert.equal(lineupGenerationActive([{ status: "completed" }, { status: "pending" }]), true);
  assert.equal(lineupGenerationActive([{ status: "running" }]), true);

  assert.equal(nextLineupPollDelay({ hidden: false, jobs: [{ status: "completed" }] }), null);
  assert.equal(nextLineupPollDelay({ hidden: false, jobs: [] }), null);
  assert.equal(
    nextLineupPollDelay({ hidden: false, jobs: [{ status: "running" }] }),
    LINEUP_ACTIVE_POLL_MS,
  );
  assert.equal(nextLineupPollDelay({ hidden: true, jobs: [{ status: "running" }] }), null);
  assert.equal(nextLineupPollDelay({ hidden: false, error: true }), LINEUP_ERROR_POLL_MS);
  assert.equal(nextLineupPollDelay({ hidden: true, error: true }), null);
});

test("onboarding polling stops after the logo lineup is settled", () => {
  assert.equal(onboardingSetupNeedsPolling(null), false);
  assert.equal(onboardingSetupNeedsPolling({ store: null, products: [] }), false);
  assert.equal(
    onboardingSetupNeedsPolling({ store: { logo_url: null }, products: [] }),
    false,
  );
  assert.equal(
    onboardingSetupNeedsPolling({ store: { logo_url: "https://logo" }, products: [] }),
    true,
  );
  assert.equal(
    onboardingSetupNeedsPolling({
      store: { logo_url: "https://logo" },
      products: [{ ready: true, status: "ready", completed: 1, total: 3 }],
    }),
    true,
  );
  assert.equal(
    onboardingSetupNeedsPolling({
      store: { logo_url: "https://logo" },
      products: [
        { ready: true, status: "ready", completed: 3, total: 3 },
        { ready: false, status: "failed", completed: 0, total: 2 },
      ],
    }),
    false,
  );
  assert.equal(
    nextOnboardingPollDelay({
      hidden: false,
      setup: {
        store: { logo_url: "https://logo" },
        products: [{ ready: true, status: "ready", completed: 3, total: 3 }],
      },
    }),
    null,
  );
  assert.equal(
    nextOnboardingPollDelay({
      hidden: false,
      setup: {
        store: { logo_url: "https://logo" },
        products: [{ ready: false, status: "pending", completed: 0, total: 0 }],
      },
    }),
    ONBOARDING_POLL_MS,
  );
  assert.equal(nextOnboardingPollDelay({ hidden: true, error: true }), null);
});

test("dashboard pollers no longer reschedule forever after work finishes", () => {
  const lineup = readFileSync("components/dashboard/lineup-logo.tsx", "utf8");
  const onboarding = readFileSync("components/dashboard/store-onboarding.tsx", "utf8");
  assert.match(lineup, /nextLineupPollDelay/);
  assert.doesNotMatch(lineup, /timer = setTimeout\(load, 3000\)/);
  assert.match(lineup, /visibilitychange/);
  assert.match(lineup, /setPollRevision/);
  assert.match(onboarding, /nextOnboardingPollDelay/);
  assert.doesNotMatch(onboarding, /setInterval\(refresh, 15000\)/);
  assert.match(onboarding, /visibilitychange/);
});
