import { rawAwsEventSchema, type RawAwsEvent, type SecurityEvent } from "./domain.js";

export function normalizeAwsEvents(input: readonly unknown[]): SecurityEvent[] {
  const seenIds = new Set<string>();

  return input.map((candidate) => {
    const event: RawAwsEvent = rawAwsEventSchema.parse(candidate);
    if (seenIds.has(event.id)) {
      throw new Error(`Duplicate event ID: ${event.id}`);
    }
    seenIds.add(event.id);

    return {
      eventId: event.id,
      source: event.source,
      occurredAt: event.timestamp,
      action: event.eventName,
      actor: event.actor,
      sourceIp: event.sourceIp,
      resource: event.resource,
      attributes: event.metadata
    };
  }).sort((left, right) => left.occurredAt.localeCompare(right.occurredAt));
}
