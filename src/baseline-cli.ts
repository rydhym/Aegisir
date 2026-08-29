import { credentialCompromiseFixture } from "./baseline-fixture.js";
import { runOfflineBaseline } from "./baseline.js";

const run = runOfflineBaseline(
  "What actor attached an administrative policy and what source IP was used?",
  credentialCompromiseFixture
);

process.stdout.write(`${JSON.stringify(run, null, 2)}\n`);
