import type { BaselineDocument } from "./baseline.js";

export const credentialCompromiseFixture: readonly BaselineDocument[] = [
  {
    id: "event-login-001",
    source: "cloudtrail",
    text: "timestamp=2026-08-18T09:05:00Z; event=ConsoleLogin; actor=alice; sourceIp=198.51.100.125; mfaUsed=false; resource=aws-console"
  },
  {
    id: "event-policy-002",
    source: "cloudtrail",
    text: "timestamp=2026-08-18T09:07:00Z; event=AttachUserPolicy; actor=alice; sourceIp=198.51.100.125; policy=AdministratorAccess; resource=iam-user-alice"
  },
  {
    id: "event-s3-003",
    source: "cloudtrail",
    text: "timestamp=2026-08-18T09:09:00Z; event=GetObject; actor=alice; sourceIp=198.51.100.125; resource=customer-data/export.csv"
  },
  {
    id: "event-benign-004",
    source: "cloudtrail",
    text: "timestamp=2026-08-18T09:10:00Z; event=PutObject; actor=deployment; sourceIp=203.0.113.20; resource=company-assets/release.zip"
  }
];
