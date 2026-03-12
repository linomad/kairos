import { z } from "zod";

import type { ThresholdProfile, ThresholdProfileId } from "./types";
import v03Profile from "./thresholdProfiles/v0.3.json";

const ThresholdProfileSchema = z.object({
  id: z.literal("v0.3"),
  decision: z.object({
    mvrv: z.object({
      lowValuation: z.number().positive(),
      lowValuationObservation: z.number().positive(),
      heat: z.number().positive(),
      holdCaution: z.number().positive()
    }),
    priceToSma200w: z.object({
      lowValuation: z.number().positive(),
      lowValuationObservation: z.number().positive(),
      heat: z.number().positive(),
      holdCaution: z.number().positive()
    }),
    drawdown: z.object({
      deep: z.number().negative(),
      shallow: z.number().negative()
    }),
    supply: z.object({
      supportLossShare: z.number().min(0).max(1),
      supportDelta30d: z.number(),
      contradictLossShare: z.number().min(0).max(1),
      contradictDelta30d: z.number()
    })
  })
});

const parsedV03Profile = ThresholdProfileSchema.parse(v03Profile);

const PROFILE_REGISTRY: Record<ThresholdProfileId, ThresholdProfile> = {
  "v0.3": parsedV03Profile
};

export function parseThresholdProfile(input: unknown): ThresholdProfile {
  return ThresholdProfileSchema.parse(input);
}

export function getThresholdProfile(profileId: ThresholdProfileId = "v0.3"): ThresholdProfile {
  return PROFILE_REGISTRY[profileId];
}
