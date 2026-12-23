import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setFrontendLanguage } from "@/lib/i18n";
import { useCharacterAvatarCatalog } from "@/lib/character-avatar";

import { hitDetailsFixture } from "../../../dev/hit-snapshot-fixture";
import { DetailSummary } from "./main-dps-detail-summary";

const TEAM_SNAPSHOT = {
  ...hitDetailsFixture,
  kind: "team",
  characterId: null,
  characterName: null,
  characterColor: null,
  metrics: {
    ...hitDetailsFixture.metrics,
    maxHitCharacterId: 1003,
    maxHitCharacterName: "早雾",
  },
};

describe("main DPS detail summary", () => {
  beforeEach(() => {
    setFrontendLanguage("zh-CN");
    useCharacterAvatarCatalog.setState(
      new Map([[1003, "res/images/characters/player_003.png"]]),
      true,
    );
  });

  afterEach(() => {
    useCharacterAvatarCatalog.setState(new Map(), true);
  });

  it("shows the max hit owner avatar and name in the team detail summary", () => {
    const html = renderToStaticMarkup(
      <DetailSummary snapshot={TEAM_SNAPSHOT} />,
    );
    expect(html).toContain("最高伤害");
    expect(html).toContain("早雾");
    expect(html).toContain("player_003.png");
  });

  it("keeps the max hit metric unlabeled when the hit has no owner", () => {
    const html = renderToStaticMarkup(
      <DetailSummary
        snapshot={{
          ...TEAM_SNAPSHOT,
          metrics: {
            ...TEAM_SNAPSHOT.metrics,
            maxHitCharacterId: null,
            maxHitCharacterName: null,
          },
        }}
      />,
    );
    expect(html).toContain("最高伤害");
    expect(html).not.toContain("早雾");
    expect(html).not.toContain("<img");
  });
});
