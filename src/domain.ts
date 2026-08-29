import { z } from "zod";

export const rawAwsEventSchema = z.object({
  id: z.string().min(1).max(128),
  source: z.enum(["cloudtrail", "guardduty", "vpc-flow"]),
  timestamp: z.iso.datetime({ offset: true }),
  eventName: z.string().min(1).max(128),
  actor: z.string().min(1).max(256),
  sourceIp: z.string().min(1).max(64),
  resource: z.string().min(1).max(512),
  metadata: z.record(z.string(), z.unknown()).default({})
}).strict();

export type RawAwsEvent = z.infer<typeof rawAwsEventSchema>;

export interface SecurityEvent {
  readonly eventId: string;
  readonly source: RawAwsEvent["source"];
  readonly occurredAt: string;
  readonly action: string;
  readonly actor: string;
  readonly sourceIp: string;
  readonly resource: string;
  readonly attributes: Readonly<Record<string, unknown>>;
}

export interface GroundTruth {
  readonly scenarioId: string;
  readonly incidentType: "credential-compromise";
  readonly relevantEventIds: readonly string[];
  readonly orderedEventIds: readonly string[];
}

export interface Scenario {
  readonly id: string;
  readonly description: string;
  readonly events: readonly RawAwsEvent[];
  readonly groundTruth: GroundTruth;
}

export interface EvidenceClaim {
  readonly text: string;
  readonly eventIds: readonly string[];
}

export interface IncidentAnalysis {
  readonly incidentDetected: boolean;
  readonly incidentType: "credential-compromise" | "none";
  readonly confidence: number;
  readonly relevantEventIds: readonly string[];
  readonly timeline: readonly SecurityEvent[];
  readonly claims: readonly EvidenceClaim[];
}
