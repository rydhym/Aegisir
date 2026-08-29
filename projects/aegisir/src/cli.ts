import { correlateCredentialCompromise } from "./correlation.js";
import { evaluateEventSet } from "./evaluation.js";
import { normalizeAwsEvents } from "./ingestion.js";
import { generateCredentialCompromiseScenario } from "./simulator.js";

const scenario = generateCredentialCompromiseScenario(42);
const events = normalizeAwsEvents(scenario.events);
const analysis = correlateCredentialCompromise(events);
const metrics = evaluateEventSet(analysis.relevantEventIds, scenario.groundTruth.relevantEventIds);

process.stdout.write(`${JSON.stringify({
  scenario: scenario.id,
  incident: analysis.incidentType,
  confidence: analysis.confidence,
  evidenceLinkedClaims: analysis.claims,
  timeline: analysis.timeline.map(({ eventId, occurredAt, action, actor, sourceIp, resource }) => ({ eventId, occurredAt, action, actor, sourceIp, resource })),
  metrics
}, null, 2)}\n`);
