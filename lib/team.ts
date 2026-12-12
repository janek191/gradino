export const TEAM_PASSWORD = "GrAdIno";

export function passwordMatches(value: string): boolean {
  return value.trim() === TEAM_PASSWORD;
}
