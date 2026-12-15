import { describe, expect, it } from "vitest";
import { findErrataPosts, htmlToLines, matchCard, parseErrataPost } from "./riotErrata";

// Shaped like Riot's posts: title, date, intro, then name / [NEW TEXT] / ▲ / [OLD TEXT] per card.
const POST = `<html><head><script>var x = "[NEW TEXT]";</script></head><body>
<h1>Radiance Errata Updates</h1><div>Announcements<time>2026-10-09T16:00:00.000Z</time></div>
<p>Hey Riftbounders! Here&#x27;s some errata.</p>
<h3>Radiance Cards</h3>
<h4>Elnuk Herd</h4><p>[NEW TEXT]</p><p>When you play me, give a friendly unit +3 [M] this turn.</p><p>▲</p><p>[OLD TEXT]</p><p>When you play me, give another friendly unit +3 [M] this turn.</p>
<h3>Older Cards</h3>
<h4>Forbidden Technique</h4><p>[NEW TEXT]</p><p>Ready a unit.</p><p>Then banish this.</p><p>▲</p><p>[OLD TEXT]</p><p>Ready a unit.</p><p>Banish this.</p>
<h2>Related Articles</h2><p>Some Card</p><p>[NEW TEXT]</p>
</body></html>`;

describe("Riot errata posts", () => {
  it("reads each card's new and old text, the title and the publish date", () => {
    const p = parseErrataPost(POST, "u");
    expect(p.title).toBe("Radiance Errata Updates");
    expect(p.publishedOn).toBe("2026-10-09");
    expect(p.entries).toEqual([
      { name: "Elnuk Herd", newText: "When you play me, give a friendly unit +3 [M] this turn.", oldText: "When you play me, give another friendly unit +3 [M] this turn." },
      { name: "Forbidden Technique", newText: "Ready a unit.\nThen banish this.", oldText: "Ready a unit.\nBanish this." },
    ]);
  });

  it("drops scripts and decodes entities", () => {
    expect(htmlToLines(POST)).not.toContain('var x = "[NEW TEXT]";');
    expect(htmlToLines(POST)).toContain("Hey Riftbounders! Here's some errata.");
  });

  it("finds errata posts on the news index, in any category", () => {
    const news = `<a href="/en-us/news/announcements/radiance-errata-updates/">x</a>
      {"url":"/en-us/news/rules-and-releases/riftbound-origins-card-errata"}
      <a href="/en-us/news/announcements/july-ban-list-updates/">ban</a>`;
    expect(findErrataPosts(news).sort()).toEqual([
      "https://playriftbound.com/en-us/news/announcements/radiance-errata-updates/",
      "https://playriftbound.com/en-us/news/rules-and-releases/riftbound-origins-card-errata/",
    ]);
  });

  it("matches errata names to catalogue cards loosely", () => {
    const cards = [
      { id: "1", name: "Rek'Sai, Swarm Queen" },
      { id: "2", name: "The Dreaming Tree" },
      { id: "3", name: "Annie, Dark Child, Starter" },
    ];
    expect(matchCard("Rek’Sai, Swarm Queen", cards)).toBe("1");
    expect(matchCard("Dreaming Tree", cards)).toBe("2");
    expect(matchCard("Dark Child, Starter", cards)).toBe("3");
    expect(matchCard("Nobody", cards)).toBeNull();
  });
});
