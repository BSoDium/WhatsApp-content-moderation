export interface ModelScore {
  model: string;
  total: number;
  missed: number;
  wronglyFlagged: number;
  errors: number;
  latenciesMs: number[];
}

export function correctCount({ total, missed, wronglyFlagged, errors }: ModelScore): number {
  return total - missed - wronglyFlagged - errors;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function formatScore(score: ModelScore): string {
  const latency = median(score.latenciesMs);
  const speed = latency === null ? 'no reply' : `median ${Math.round(latency)} ms`;
  return `${score.model}: ${correctCount(score)}/${score.total} as expected, ${score.missed} missed, ${score.wronglyFlagged} wrongly flagged, ${score.errors} errors, ${speed}`;
}
