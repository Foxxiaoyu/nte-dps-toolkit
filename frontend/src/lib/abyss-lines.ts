import type { AbyssHalf } from "@/lib/tauri/generated/AbyssHalf";
import type { TimelineScope } from "@/lib/tauri/generated/TimelineScope";

export const lineLabelKeys = {
  first: "Ascending Line",
  middle: "Middle Line",
  second: "Descending Line",
} satisfies Record<AbyssHalf, string>;

export const battleScopes: { id: TimelineScope; labelKey: string }[] = [
  { id: "all", labelKey: "Whole Battle" },
  { id: "upper", labelKey: lineLabelKeys.first },
  { id: "middle", labelKey: lineLabelKeys.middle },
  { id: "lower", labelKey: lineLabelKeys.second },
];
