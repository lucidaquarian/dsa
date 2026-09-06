import { describe, expect, it } from 'vitest';
import { registry } from '@/algorithms';
import { narrationSteps } from '@/engine/narration';
import { type VoiceLike, bestVoice, forSpeech, rankVoices } from '@/engine/speech';

describe('spoken form', () => {
  it('reads notation the way a person would say it', () => {
    // Literals worked out by hand. Without these a voice says "oh, open paren, n, log, n" and
    // "a, bracket, j", which is most of what makes it sound wrong.
    expect(forSpeech('It runs in O(n log n) time.')).toBe('It runs in order n log n time.');
    expect(forSpeech('O(1) lookup.')).toBe('constant time lookup.');
    expect(forSpeech('Worst case O(n²).')).toBe('Worst case order n squared.');
    expect(forSpeech('Compare a[j] and a[j + 1].')).toBe('Compare a of j and a of j + 1.');
    expect(forSpeech('2 × 8 = 16')).toBe('2 times 8 = 16');
    expect(forSpeech('Nodes 3 → 7.')).toBe('Nodes 3 to 7.');
    expect(forSpeech('at most n ≤ 12')).toBe('at most n at most 12');
    expect(forSpeech('sizes 5–9')).toBe('sizes 5 to 9');
    expect(forSpeech('the sum of [1, 14] values')).toBe('the sum of 1 to 14 values');
    // Half-open, and with expressions rather than numbers at the ends.
    expect(forSpeech('the block [0, 2) holds')).toBe('the block 0 up to 2 holds');
    expect(forSpeech('the block [i, i + 2^k) is')).toBe('the block i up to i + 2 to the k is');
    expect(forSpeech('no use here — part of it lies outside')).toBe(
      'no use here, part of it lies outside',
    );
    expect(forSpeech('2^10 bits')).toBe('2 to the 10 bits');
  });

  it('leaves ordinary prose exactly as it is', () => {
    const plain = 'The unsorted part is indices 0 to 15, and the largest value bubbles to the end.';
    expect(forSpeech(plain)).toBe(plain);
  });

  it('never drops the words around the notation it rewrites', () => {
    // A rewrite that swallowed a clause would still sound fluent while saying something the page
    // did not write, which is the failure this guards against.
    const text = 'The scan costs O(n log n) here, but a[i] stays put and the total is 2 × 3.';
    const said = forSpeech(text);
    for (const word of ['scan', 'costs', 'here', 'stays', 'put', 'total']) {
      expect(said).toContain(word);
    }
    expect(said).toContain('order n log n');
    expect(said).toContain('a of i');
  });

  it('leaves no bare bracket or caret in any narration in the catalogue', () => {
    const offenders: string[] = [];
    for (const algorithm of registry.all) {
      for (const step of narrationSteps(algorithm.run(algorithm.generateInput(3)))) {
        const said = forSpeech(step.text);
        if (/\bO\(|\[[a-z0-9]|\^\d|[²³×→≤≥≠]/i.test(said)) {
          offenders.push(`${algorithm.id}: ${said}`);
        }
      }
    }
    expect(offenders.slice(0, 5)).toEqual([]);
  });
});

describe('voice ranking', () => {
  const voice = (name: string, lang = 'en-US', localService = true): VoiceLike => ({
    name,
    lang,
    localService,
  });

  it('puts the neural voices above the robotic ones', () => {
    // The browser's own default is whatever the system nominates, which on Linux is eSpeak and
    // on Windows is usually David — exactly the two this has to rank last.
    const installed = [
      voice('eSpeak English'),
      voice('Microsoft David Desktop'),
      voice('Microsoft Aria Online (Natural)'),
      voice('Google US English', 'en-US', false),
    ];
    const ranked = rankVoices(installed).map((v) => v.name);
    // Which of the two neural voices wins is a judgement call and not worth pinning; that both
    // of them beat both of the robotic ones is the whole point of the ranking.
    expect(ranked.slice(0, 2).sort()).toEqual([
      'Google US English',
      'Microsoft Aria Online (Natural)',
    ]);
    expect(ranked.slice(-2).sort()).toEqual(['Microsoft David Desktop', 'eSpeak English']);
  });

  it('ranks the system default below an ordinary voice when the default is a known bad one', () => {
    // This is the case that matters on Windows, where Microsoft David *is* the default. Without
    // the penalty its default bonus carries it above an unremarkable but better-sounding voice.
    const windowsDefault: VoiceLike = {
      name: 'Microsoft David Desktop',
      lang: 'en-US',
      localService: true,
      default: true,
    };
    expect(bestVoice([windowsDefault, voice('Alex')])?.name).toBe('Alex');
  });

  it('prefers a local premium voice to a network one', () => {
    // macOS enhanced voices are local and excellent, so localService alone must not decide it.
    const ranked = rankVoices([
      voice('Nicky (Enhanced)'),
      voice('Some Network Voice', 'en-US', false),
    ]);
    expect(ranked[0]?.name).toBe('Nicky (Enhanced)');
  });

  it('ignores voices for other languages', () => {
    const ranked = rankVoices([voice('Google Deutsch', 'de-DE', false), voice('Alex', 'en-US')]);
    expect(ranked.map((v) => v.name)).toEqual(['Alex']);
  });

  it('has nothing to offer when nothing is installed', () => {
    expect(bestVoice([])).toBeNull();
    expect(bestVoice([voice('Google Deutsch', 'de-DE', false)])).toBeNull();
  });

  it('is a total order, so the pick does not wobble between calls', () => {
    const installed = [voice('Bravo'), voice('Alpha'), voice('Charlie')];
    const once = rankVoices(installed).map((v) => v.name);
    const again = rankVoices([...installed].reverse()).map((v) => v.name);
    expect(once).toEqual(again);
  });
});
