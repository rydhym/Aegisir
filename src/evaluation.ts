export interface SetMetrics {
  readonly truePositives: number;
  readonly falsePositives: number;
  readonly falseNegatives: number;
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
}

export function evaluateEventSet(predictedIds: readonly string[], expectedIds: readonly string[]): SetMetrics {
  const predicted = new Set(predictedIds);
  const expected = new Set(expectedIds);
  const truePositives = [...predicted].filter((id) => expected.has(id)).length;
  const falsePositives = predicted.size - truePositives;
  const falseNegatives = expected.size - truePositives;
  const precision = predicted.size === 0 ? 0 : truePositives / predicted.size;
  const recall = expected.size === 0 ? (predicted.size === 0 ? 1 : 0) : truePositives / expected.size;
  const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall);
  return { truePositives, falsePositives, falseNegatives, precision, recall, f1 };
}
