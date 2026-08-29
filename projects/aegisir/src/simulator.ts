import type { RawAwsEvent, Scenario } from "./domain.js";

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function generateCredentialCompromiseScenario(seed = 42): Scenario {
  const random = seededRandom(seed);
  const attackerOctet = 100 + Math.floor(random() * 100);
  const attackerIp = `198.51.100.${attackerOctet}`;
  const actor = "arn:aws:iam::123456789012:user/alice";
  const events: RawAwsEvent[] = [
    event("evt-benign-1", "2026-08-18T09:00:00.000Z", "ListBuckets", actor, "203.0.113.10", "arn:aws:s3:::company-assets"),
    event("evt-login", "2026-08-18T09:05:00.000Z", "ConsoleLogin", actor, attackerIp, "arn:aws:console", { newSourceIp: true, mfaUsed: false }),
    event("evt-enumerate", "2026-08-18T09:06:00.000Z", "ListUsers", actor, attackerIp, "arn:aws:iam::123456789012:root"),
    event("evt-escalate", "2026-08-18T09:07:00.000Z", "AttachUserPolicy", actor, attackerIp, actor, { policyArn: "arn:aws:iam::aws:policy/AdministratorAccess" }),
    event("evt-exfil", "2026-08-18T09:09:00.000Z", "GetObject", actor, attackerIp, "arn:aws:s3:::customer-data/export.csv", { bytesTransferred: 52428800 }),
    event("evt-benign-2", "2026-08-18T09:10:00.000Z", "PutObject", "arn:aws:iam::123456789012:role/deployment", "203.0.113.20", "arn:aws:s3:::company-assets/release.zip")
  ];

  return {
    id: `credential-compromise-${seed}`,
    description: "Compromised IAM credentials are used to log in, enumerate IAM, escalate privileges, and access sensitive data.",
    events,
    groundTruth: {
      scenarioId: `credential-compromise-${seed}`,
      incidentType: "credential-compromise",
      relevantEventIds: ["evt-login", "evt-enumerate", "evt-escalate", "evt-exfil"],
      orderedEventIds: ["evt-login", "evt-enumerate", "evt-escalate", "evt-exfil"]
    }
  };
}

function event(
  id: string,
  timestamp: string,
  eventName: string,
  actor: string,
  sourceIp: string,
  resource: string,
  metadata: Record<string, unknown> = {}
): RawAwsEvent {
  return { id, source: "cloudtrail", timestamp, eventName, actor, sourceIp, resource, metadata };
}
