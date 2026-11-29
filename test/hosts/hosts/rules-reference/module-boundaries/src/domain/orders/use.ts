import { audit } from "../../infrastructure/store.js";
import { normalize } from "../payments/index.js";
import { settle } from "../payments/index.js";
import type { Credit } from "../payments/internal.js";
import { charge } from "../payments/internal.js";
// verule-ignore-next-code-line module-boundaries -- Legacy import during migration.
import {
  charge as legacyCharge,
  normalize as normalizeLegacyPaymentDuringMigration,
} from "../payments/internal.js";
export const load = (path: string) => import(path);

export const run = (credit: Credit) =>
  [
    charge,
    normalize,
    settle,
    audit,
    legacyCharge,
    normalizeLegacyPaymentDuringMigration,
  ].map((apply) => apply(credit));
