export type ArtworkServiceIssue = {
  code: "balance_exhausted" | "unavailable";
  message: string;
};

export class ArtworkServiceError extends Error {
  constructor(public issue: ArtworkServiceIssue) {
    super(issue.message);
  }
}

/** Retain actionable provider failures without storing response bodies or credentials. */
export async function artworkServiceError(response: Response) {
  const body = (await response.text()).slice(0, 4000);
  const exhausted = response.status === 403 && /exhausted balance/i.test(body);
  return new ArtworkServiceError({
    code: exhausted ? "balance_exhausted" : "unavailable",
    message: exhausted
      ? "Automated artwork service balance exhausted. An admin must top up the fal.ai account. This is a service issue, not a detected logo defect."
      : `Automated artwork service unavailable (HTTP ${response.status}). This is a service issue, not a detected logo defect.`,
  });
}
