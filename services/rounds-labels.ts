import type { Draft } from "./rounds-outbox";
import type { Outcome } from "./rounds-api";
export const declarationLabels: Record<Outcome,string> = { passed:"Passed",failed:"Failed",needs_review:"Needs review",not_applicable:"N/A" };
const queueLabels: Record<Draft["state"],string> = {draft:"Draft",saved:"Saved on device",uploading:"Uploading",received:"Server received",blocked:"Action needed"};
export const queueLabel = (state: Draft["state"]) => queueLabels[state];
export const declarationLabel = (state: Outcome) => declarationLabels[state];
