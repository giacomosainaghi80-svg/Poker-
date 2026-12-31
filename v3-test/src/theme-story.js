(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PokerThemeStory = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TONES = ['cheerful', 'mild', 'dark', 'horror'];
  const TONE_INDEX = Object.fromEntries(TONES.map((tone, index) => [tone, index]));
  const CHAPTERS = {
    casino: {
      cheerful: { name: 'The Arrival', variant: 0, line: 'The room opens above the city.' },
      mild: { name: 'The High Roller', variant: 2, line: 'The table gives the pot its full attention.' },
      dark: { name: 'The Sharks', variant: 1, line: 'The reflections begin to look predatory.' },
      horror: { name: 'The Closed Room', variant: 1, line: 'Every empty chair is watching.' },
    },
    clockwork: {
      cheerful: { name: 'Calibration', variant: 0, line: 'The instrument measures a balanced hand.' },
      mild: { name: 'The Grand Escapement', variant: 0, line: 'The calculation becomes visible.' },
      dark: { name: 'Pressure', variant: 1, line: 'Tolerance narrows around the players.' },
      horror: { name: 'No Manual Release', variant: 1, line: 'The machine no longer waits for permission.' },
    },
    wonderland: {
      cheerful: { name: 'The Tea Table', variant: 0, line: 'Everything is strange, but still hospitable.' },
      mild: { name: 'The Rabbit Hole', variant: 0, line: 'The path bends toward the hand.' },
      dark: { name: 'The Queen’s Verdict', variant: 1, line: 'The roses change colour before judgement.' },
      horror: { name: 'The Cheshire Abyss', variant: 2, line: 'The eyes arrive before the world understands why.' },
    },
    skybound: {
      cheerful: { name: 'First Flight', variant: 0, line: 'Two lives rise on the same current.' },
      mild: { name: 'The Bond', variant: 1, line: 'Ancient stone answers the dragon’s fire.' },
      dark: { name: 'The Last Oath', variant: 1, line: 'The sky remembers what the riders sacrificed.' },
      horror: { name: 'The Nameless Depth', variant: 2, line: 'The dragon turns outward to protect the table.' },
    },
    dystopia: {
      cheerful: { name: 'Night Market', variant: 0, line: 'The city is beautiful enough to trust.' },
      mild: { name: 'The Divide', variant: 0, line: 'The upper city notices the game below.' },
      dark: { name: 'The Broadcast', variant: 1, line: 'Every screen has chosen the same hand.' },
      horror: { name: 'No Exit', variant: 2, line: 'The city has calculated one player too many.' },
    },
  };
  const CARD_BACKS = {
    casino: ['casino-red', 'casino-blue'],
    clockwork: ['clockwork-brass', 'clockwork-cyan', 'clockwork-enamel'],
    wonderland: ['wonderland-checker', 'wonderland-queen', 'wonderland-cat'],
    skybound: ['skybound-sapphire', 'skybound-ember', 'skybound-ivory'],
    dystopia: ['dystopia-cyan', 'dystopia-surveillance', 'dystopia-signal'],
  };

  function hash(value) {
    let h = 2166136261;
    for (const ch of String(value || 'poker')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function cardBack(theme, table, allInsSeen) {
    const family = CARD_BACKS[theme] ? theme : 'casino';
    const count = Math.max(0, Math.floor(Number(allInsSeen) || 0));
    if (family === 'casino' && count > 0 && hash(`${table}:${count}:casino-prestige`) % 100 < 2) {
      return { key: 'casino-prestige', family, index: -1, rare: true, allInsSeen: count };
    }
    const choices = CARD_BACKS[family], offset = hash(`${table}:${family}:card-backs`) % choices.length;
    const index = (offset + count) % choices.length;
    return { key: choices[index], family, index, rare: false, allInsSeen: count };
  }

  function random(seed) {
    let x = hash(seed) || 1;
    return function () {
      x ^= x << 13; x >>>= 0;
      x ^= x >>> 17;
      x ^= x << 5; x >>>= 0;
      return x / 4294967296;
    };
  }

  const number = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  function signals(context) {
    const ctx = context || {};
    const allIns = Math.max(0, Math.floor(number(ctx.allInsSeen, 0)));
    const shortBB = Math.max(0, number(ctx.shortStackBB, 100));
    const rebuys = Math.max(0, Math.floor(number(ctx.rebuyCount, 0)));
    const startEquity = clamp(number(ctx.startEquity, .5), 0, 1);
    const equitySpread = clamp(number(ctx.equitySpread, .2), 0, 1);
    const stackRatio = Math.max(1, number(ctx.stackRatio, 1));
    const potSignificance = Math.max(0, number(ctx.potSignificance, 1));
    let risk = 0;
    const reasons = [];

    if (shortBB <= 10) { risk += 2.4; reasons.push('a player has ten big blinds or fewer'); }
    else if (shortBB <= 20) { risk += 1.2; reasons.push('a player is short-stacked'); }
    if (ctx.atRisk) { risk += 1.8; reasons.push('a player’s stack is at risk'); }
    if (ctx.bustOut) { risk += 3; reasons.push('the hand can eliminate a player'); }
    if (ctx.lostInitialBuyIn) { risk += 1.3; reasons.push('the first buy-in has already been lost'); }
    if (rebuys >= 1) { risk += Math.min(2.2, .8 + rebuys * .45); reasons.push(rebuys === 1 ? 'a rebuy has entered the story' : 'multiple rebuys have raised the stakes'); }
    if (startEquity <= .25) { risk += 1.2; reasons.push('a player began as a large underdog'); }
    if (ctx.lostWhileAhead) { risk += 2; reasons.push('a player lost after leading'); }
    if (ctx.rivered) { risk += 1.8; reasons.push('the river changed the winner'); }
    if (number(ctx.rivalryLosses, 0) >= 2) { risk += 1.5; reasons.push('the same opponent has won this confrontation repeatedly'); }
    if (number(ctx.aheadLosses, 0) >= 2) { risk += 1.3; reasons.push('several all-ins have been lost while ahead'); }
    if (potSignificance >= 2) { risk += 1.5; reasons.push('the pot is at least two median buy-ins'); }
    else if (potSignificance >= 1.2) { risk += .7; reasons.push('the pot is larger than a typical buy-in'); }
    if (number(ctx.playerCount, 2) >= 4) { risk += .5; reasons.push('the all-in is multi-way'); }

    const balanced = equitySpread <= .16 && stackRatio <= 1.8 && !ctx.atRisk && !ctx.bustOut && !ctx.lostWhileAhead && !ctx.rivered;
    if (balanced) reasons.push('the game is balanced');

    // Darkness is earned gradually. The first two all-ins stay welcoming/mild. Horror needs history plus harm,
    // or a long session that has naturally exposed most of the lighter chapters.
    const wildcard = allIns >= 2 && random(`${ctx.seed || 'table'}:${ctx.handNo || 0}:wildcard`)() < .05;
    const darkUnlocked = allIns >= 2 && (allIns >= 3 || rebuys >= 1 || !!ctx.lostInitialBuyIn || !!ctx.bustOut || wildcard);
    const horrorUnlocked = allIns >= 2 && ((allIns >= 5 && risk >= 3.7) || allIns >= 8 || wildcard);
    if (wildcard) reasons.push('a rare nightmare chapter broke through its normal lock');
    return { allIns, risk, reasons, balanced, darkUnlocked, horrorUnlocked, wildcard, equitySpread, potSignificance };
  }

  function transitionAllows(previous, next) {
    if (!TONES.includes(previous)) return true;
    if (previous === 'horror') return next === 'horror' || next === 'dark';
    if (previous === 'dark') return next === 'horror' || next === 'dark' || next === 'mild';
    if (previous === 'cheerful') return next !== 'horror';
    return true;
  }

  function chooseTone(context) {
    const ctx = context || {};
    const s = signals(ctx);
    if (TONES.includes(ctx.forcedTone)) {
      const forced = ctx.forcedTone;
      if (!transitionAllows(ctx.previousTone, forced)) return ctx.previousTone === 'horror' ? 'dark' : 'mild';
      return forced;
    }
    if (s.wildcard) {
      const rare = !ctx.previousTone || ctx.previousTone === 'cheerful' ? 'dark' : 'horror';
      if (transitionAllows(ctx.previousTone, rare)) return rare;
    }

    const weights = { cheerful: 1.15, mild: 2.1, dark: s.darkUnlocked ? .45 : 0, horror: s.horrorUnlocked ? .12 : 0 };
    if (s.balanced) { weights.cheerful += 2.4; weights.mild += 1.1; }
    if (s.risk > 0) { weights.dark += s.darkUnlocked ? s.risk * .7 : 0; weights.horror += s.horrorUnlocked ? Math.max(0, s.risk - 2.4) * .55 : 0; weights.cheerful *= 1 / (1 + s.risk * .22); }
    if (s.potSignificance >= 1.5) weights.mild += .8;

    // Keep every unlocked tone discoverable and favor chapters that this phone has seen less often.
    const seen = ctx.seenToneCounts || {};
    for (const tone of TONES) {
      if (weights[tone] <= 0) continue;
      const count = Math.max(0, number(seen[tone], 0));
      weights[tone] *= 1 + 1.1 / (1 + count);
      weights[tone] = Math.max(weights[tone], tone === 'horror' ? .12 : .22);
      if (!transitionAllows(ctx.previousTone, tone)) weights[tone] = 0;
    }

    const available = TONES.filter(tone => weights[tone] > 0);
    if (!available.length) return ctx.previousTone === 'horror' ? 'dark' : 'mild';
    const total = available.reduce((sum, tone) => sum + weights[tone], 0);
    let pick = random(`${ctx.seed || 'table'}:${s.allIns}:${ctx.handNo || 0}:${ctx.previousTone || 'start'}`)() * total;
    for (const tone of available) { pick -= weights[tone]; if (pick <= 0) return tone; }
    return available[available.length - 1];
  }

  function select(theme, context) {
    const family = CHAPTERS[theme] ? theme : 'casino';
    const tone = chooseTone(context);
    const chapter = CHAPTERS[family][tone];
    const s = signals(context);
    return {
      theme: family,
      tone,
      toneIndex: TONE_INDEX[tone],
      chapter: chapter.name,
      variant: chapter.variant,
      line: chapter.line,
      reasons: s.reasons.slice(0, 4),
      risk: +s.risk.toFixed(2),
      darkUnlocked: s.darkUnlocked,
      horrorUnlocked: s.horrorUnlocked,
      pressure: clamp((s.risk / 7) + Math.max(0, s.potSignificance - .7) * .18, 0, 1),
    };
  }

  function nextHistory(history, story) {
    const current = history || {};
    const counts = Object.assign({ cheerful: 0, mild: 0, dark: 0, horror: 0 }, current.seenToneCounts || {});
    if (story && TONES.includes(story.tone)) counts[story.tone]++;
    return { previousTone: story ? story.tone : current.previousTone || null, seenToneCounts: counts };
  }

  return { TONES, CHAPTERS, CARD_BACKS, hash, cardBack, signals, transitionAllows, chooseTone, select, nextHistory };
});
