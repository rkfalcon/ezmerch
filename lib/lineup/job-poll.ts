export const LINEUP_ACTIVE_POLL_MS = 3000;
export const LINEUP_ERROR_POLL_MS = 10_000;
export const ONBOARDING_POLL_MS = 15_000;

export type LineupPollJob = { status: string };

export function lineupGenerationActive(jobs: LineupPollJob[]): boolean {
  return jobs.some((job) => job.status === "pending" || job.status === "running");
}

/** Next delay in ms, or null when polling should stop until new work or a visible tab. */
export function nextLineupPollDelay(options: {
  hidden: boolean;
  error?: boolean;
  jobs?: LineupPollJob[] | null;
}): number | null {
  if (options.hidden) return null;
  if (options.error) return LINEUP_ERROR_POLL_MS;
  if (!options.jobs) return LINEUP_ACTIVE_POLL_MS;
  return lineupGenerationActive(options.jobs) ? LINEUP_ACTIVE_POLL_MS : null;
}

export type OnboardingPollProduct = {
  ready: boolean;
  status: string;
  completed: number;
  total: number;
};

export function onboardingSetupNeedsPolling(setup: {
  store: { logo_url: string | null } | null;
  products: OnboardingPollProduct[];
} | null): boolean {
  if (!setup?.store?.logo_url) return false;
  if (!setup.products.length) return true;
  return setup.products.some((product) => {
    if (!["ready", "failed", "unavailable"].includes(product.status)) return true;
    return product.status === "ready" && product.total > product.completed;
  });
}

export function nextOnboardingPollDelay(options: {
  hidden: boolean;
  error?: boolean;
  setup?: {
    store: { logo_url: string | null } | null;
    products: OnboardingPollProduct[];
  } | null;
}): number | null {
  if (options.hidden) return null;
  if (options.error) return ONBOARDING_POLL_MS;
  if (!options.setup) return ONBOARDING_POLL_MS;
  return onboardingSetupNeedsPolling(options.setup) ? ONBOARDING_POLL_MS : null;
}

export function documentIsHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}
