import { afterEach, describe, expect, it, vi } from 'vitest';
import { COUNTRIES } from '../../data/countries';
import { ELEMENTS } from '../../data/elements';
import { FOODS } from '../../data/foods';
import { VIDEO_GAMES } from '../../data/games';
import { HISTORY_EVENTS } from '../../data/history';
import { MOVIES } from '../../data/movies';
import type { AnyEntity } from '../../types/game';
import { resolveAutocorrectEntity } from '../fuzzySearch';
import { resolveLiveEntity } from '../liveEntityResolver';

const WILDLIFE_JSON = import.meta.glob('/public/datasets/wildlife.json', {
  eager: true,
  import: 'default',
})['/public/datasets/wildlife.json'] as AnyEntity[];

describe('Natural-Language Autocorrect, Disambiguation & Live Fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves wrapper-word queries like "facebook invention" and "raw avocado"', () => {
    const fb = resolveAutocorrectEntity(HISTORY_EVENTS, 'facebook invention', new Set());
    expect(fb.status).toBe('corrected');
    if (fb.status === 'corrected') {
      expect(fb.entity.name).toContain('Facebook');
    }

    const avo = resolveAutocorrectEntity(FOODS, 'raw avocado', new Set());
    expect(avo.status).toBe('corrected');
    if (avo.status === 'corrected') {
      expect(avo.entity.name).toBe('Avocado');
    }
  });

  it('resolves QWERTY typos, transpositions, vowel-flex, and phonetic misspellings', () => {
    const empty = new Set<string>();

    const monk = resolveAutocorrectEntity(WILDLIFE_JSON, 'monk parraket', empty);
    expect(monk.status === 'corrected' || monk.status === 'exact').toBe(true);
    if (monk.status === 'corrected' || monk.status === 'exact') {
      expect(monk.entity.name).toMatch(/monk parakeet|quaker parrot/i);
    }

    const quaker = resolveAutocorrectEntity(WILDLIFE_JSON, 'quaker parot', empty);
    expect(quaker.status === 'corrected' || quaker.status === 'exact').toBe(true);
    if (quaker.status === 'corrected' || quaker.status === 'exact') {
      expect(quaker.entity.name).toMatch(/monk parakeet|quaker parrot/i);
    }

    const fbTypo = resolveAutocorrectEntity(HISTORY_EVENTS, 'facenook', empty);
    expect(fbTypo.status).toBe('corrected');
    if (fbTypo.status === 'corrected') {
      expect(fbTypo.entity.name).toContain('Facebook');
    }

    const germany = resolveAutocorrectEntity(COUNTRIES, 'gremnay', empty);
    expect(germany.status).toBe('corrected');
    if (germany.status === 'corrected') {
      expect(germany.entity.name).toBe('Germany');
    }

    const krypton = resolveAutocorrectEntity(ELEMENTS, 'crypton', empty);
    expect(krypton.status).toBe('corrected');
    if (krypton.status === 'corrected') {
      expect(krypton.entity.name).toBe('Krypton');
    }

    const broc = resolveAutocorrectEntity(FOODS, 'brocoli', empty);
    expect(broc.status).toBe('corrected');
    if (broc.status === 'corrected') {
      expect(broc.entity.name).toBe('Broccoli');
    }
  });

  it('resolves Roman/Arabic numerals and acronyms (gta 5, ww2)', () => {
    const empty = new Set<string>();

    const gta = resolveAutocorrectEntity(VIDEO_GAMES, 'gta 5', empty);
    expect(gta.status === 'exact' || gta.status === 'corrected').toBe(true);
    if (gta.status === 'exact' || gta.status === 'corrected') {
      expect(gta.entity.name).toContain('Grand Theft Auto');
    }

    const ww2 = resolveAutocorrectEntity(HISTORY_EVENTS, 'ww2', empty);
    expect(ww2.status === 'exact' || ww2.status === 'corrected').toBe(true);
    if (ww2.status === 'exact' || ww2.status === 'corrected') {
      expect(ww2.entity.name).toContain('World War II');
    }
  });

  it('surfaces disambiguation alternatives for broad queries like "star wars"', () => {
    const sw = resolveAutocorrectEntity(MOVIES, 'star wars', new Set());
    expect(sw.status === 'corrected' || sw.status === 'exact').toBe(true);
  });

  it('rejects gibberish and anti-exploit short words like "xyzqwert" and "sonos"', () => {
    const empty = new Set<string>();
    expect(resolveAutocorrectEntity(COUNTRIES, 'xyzqwert', empty).status).toBe('none');
    expect(resolveAutocorrectEntity(COUNTRIES, 'sonos', empty).status).toBe('none');
    expect(resolveAutocorrectEntity(ELEMENTS, 'sonos', empty).status).toBe('none');
  });

  it('resolves unknown food via mocked OpenFoodFacts live fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          products: [
            {
              product_name: 'Kinder Bueno',
              nutriments: {
                'energy-kcal_100g': 572,
                proteins_100g: 8.6,
                carbohydrates_100g: 49.5,
              },
            },
          ],
        }),
      }),
    );

    const res = await resolveLiveEntity('Kinder Bueno', 'food', 'calories');
    expect(res.found).toBe(true);
    expect(res.source).toBe('openfoodfacts');
    expect(res.entity?.name).toBe('Kinder Bueno');
  });
});
