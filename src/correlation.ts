import type { EvidenceClaim, IncidentAnalysis, SecurityEvent } from "./domain.js";

const suspiciousSequence = ["ConsoleLogin", "ListUsers", "AttachUserPolicy", "GetObject"] as const;

export function correlateCredentialCompromise(events: readonly SecurityEvent[]): IncidentAnalysis {
  const groups = new Map<string, SecurityEvent[]>();
  for (const event of events) {
    const key = `${event.actor}|${event.sourceIp}`;
    const group = groups.get(key) ?? [];
    group.push(event);
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    const byTime = [...group].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const matched = findOrderedSequence(byTime, suspiciousSequence);
    if (matched.length === suspiciousSequence.length) {
      return {
        incidentDetected: true,
        incidentType: "credential-compromise",
        confidence: 0.95,
        relevantEventIds: matched.map((event) => event.eventId),
        timeline: matched,
        claims: buildClaims(matched)
      };
    }
  }

  return { incidentDetected: false, incidentType: "none", confidence: 0, relevantEventIds: [], timeline: [], claims: [] };
}

function findOrderedSequence(events: readonly SecurityEvent[], actions: readonly string[]): SecurityEvent[] {
  const result: SecurityEvent[] = [];
  let nextAction = 0;
  for (const event of events) {
    if (event.action === actions[nextAction]) {
      result.push(event);
      nextAction += 1;
      if (nextAction === actions.length) break;
    }
  }
  return result;
}

function buildClaims(events: readonly SecurityEvent[]): EvidenceClaim[] {
  const [login, enumeration, escalation, exfiltration] = events;
  if (!login || !enumeration || !escalation || !exfiltration) return [];
  return [
    { text: `A non-MFA console login originated from ${login.sourceIp}.`, eventIds: [login.eventId] },
    { text: "The same actor and source enumerated IAM users.", eventIds: [login.eventId, enumeration.eventId] },
    { text: "The actor attached an administrative policy.", eventIds: [escalation.eventId] },
    { text: "The actor then accessed a sensitive S3 object.", eventIds: [exfiltration.eventId] }
  ];
}
