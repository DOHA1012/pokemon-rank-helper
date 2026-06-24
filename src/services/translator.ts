import db from '../data/pokemon_db.json';

export interface PokemonData {
  id: number;
  name_ko: string;
  name_en: string;
  stats: {
    hp: number;
    atk: number;
    def: number;
    spa: number;
    spd: number;
    spe: number;
  };
  types: string[];
  types_ko: string[];
}

export interface MoveData {
  id: number;
  name_ko: string;
  name_en: string;
  internal_name: string;
  type: string;
  power: number;
  accuracy: number;
  pp: number;
  category: string;
  category_ko: string;
}

export interface ItemData {
  id: number;
  name_ko: string;
  name_en: string;
  internal_name: string;
}

export interface AbilityData {
  id: number;
  name_ko: string;
  name_en: string;
  internal_name: string;
}

// Normalization function to match strings regardless of spaces, case, or hyphens
export const normalizeString = (str: string): string => {
  return str.replace(/[\s\-_']/g, '').toLowerCase();
};

class TranslatorService {
  private pokemonKoMap = new Map<string, PokemonData>();
  private pokemonEnMap = new Map<string, PokemonData>();
  private moveKoMap = new Map<string, MoveData>();
  private moveEnMap = new Map<string, MoveData>();
  private itemKoMap = new Map<string, ItemData>();
  private itemEnMap = new Map<string, ItemData>();
  private abilityKoMap = new Map<string, AbilityData>();
  private abilityEnMap = new Map<string, AbilityData>();

  constructor() {
    // Populate Pokemon mappings
    db.pokemon.forEach((p) => {
      const pData = p as PokemonData;
      this.pokemonKoMap.set(normalizeString(p.name_ko), pData);
      this.pokemonEnMap.set(normalizeString(p.name_en), pData);
    });

    // Populate Move mappings
    db.moves.forEach((m) => {
      const mData = m as MoveData;
      this.moveKoMap.set(normalizeString(m.name_ko), mData);
      this.moveEnMap.set(normalizeString(m.name_en), mData);
      this.moveEnMap.set(normalizeString(m.internal_name), mData);
    });

    // Populate Item mappings
    db.items.forEach((item) => {
      const iData = item as ItemData;
      this.itemKoMap.set(normalizeString(item.name_ko), iData);
      this.itemEnMap.set(normalizeString(item.name_en), iData);
      this.itemEnMap.set(normalizeString(item.internal_name), iData);
    });

    // Populate Ability mappings
    db.abilities.forEach((ability) => {
      const aData = ability as AbilityData;
      this.abilityKoMap.set(normalizeString(ability.name_ko), aData);
      this.abilityEnMap.set(normalizeString(ability.name_en), aData);
      this.abilityEnMap.set(normalizeString(ability.internal_name), aData);
    });
  }

  // POKEMON
  getPokemonByKo(name: string): PokemonData | undefined {
    return this.pokemonKoMap.get(normalizeString(name));
  }

  getPokemonByEn(name: string): PokemonData | undefined {
    return this.pokemonEnMap.get(normalizeString(name));
  }

  translatePokemonKoToEn(koName: string): string | undefined {
    const p = this.getPokemonByKo(koName);
    return p?.name_en;
  }

  translatePokemonEnToKo(enName: string): string | undefined {
    const p = this.getPokemonByEn(enName);
    return p?.name_ko;
  }

  getAllPokemonList(): PokemonData[] {
    return db.pokemon as PokemonData[];
  }

  // MOVES
  getMoveByKo(name: string): MoveData | undefined {
    return this.moveKoMap.get(normalizeString(name));
  }

  getMoveByEn(name: string): MoveData | undefined {
    return this.moveEnMap.get(normalizeString(name));
  }

  translateMoveKoToEn(koName: string): string | undefined {
    return this.getMoveByKo(koName)?.name_en;
  }

  translateMoveEnToKo(enName: string): string | undefined {
    return this.getMoveByEn(enName)?.name_ko;
  }

  getAllMovesList(): MoveData[] {
    return db.moves as MoveData[];
  }

  // ITEMS
  getItemByKo(name: string): ItemData | undefined {
    return this.itemKoMap.get(normalizeString(name));
  }

  getItemByEn(name: string): ItemData | undefined {
    return this.itemEnMap.get(normalizeString(name));
  }

  translateItemKoToEn(koName: string): string | undefined {
    return this.getItemByKo(koName)?.name_en;
  }

  translateItemEnToKo(enName: string): string | undefined {
    return this.getItemByEn(enName)?.name_ko;
  }

  // ABILITIES
  getAbilityByKo(name: string): AbilityData | undefined {
    return this.abilityKoMap.get(normalizeString(name));
  }

  getAbilityByEn(name: string): AbilityData | undefined {
    return this.abilityEnMap.get(normalizeString(name));
  }

  translateAbilityKoToEn(koName: string): string | undefined {
    return this.getAbilityByKo(koName)?.name_en;
  }

  translateAbilityEnToKo(enName: string): string | undefined {
    return this.getAbilityByEn(enName)?.name_ko;
  }

  // TYPES
  translateTypeEnToKo(enType: string): string {
    const typeMap: Record<string, string> = {
      Normal: '노말',
      Fire: '불꽃',
      Water: '물',
      Grass: '풀',
      Electric: '전기',
      Ice: '얼음',
      Fighting: '격투',
      Poison: '독',
      Ground: '땅',
      Flying: '비행',
      Psychic: '에스퍼',
      Bug: '벌레',
      Rock: '바위',
      Ghost: '고스트',
      Dragon: '드래곤',
      Steel: '강철',
      Dark: '악',
      Fairy: '페어리',
      Stellar: '스텔라',
    };
    return typeMap[enType] || enType;
  }

  translateTypeKoToEn(koType: string): string {
    const typeMapInverse: Record<string, string> = {
      '노말': 'Normal',
      '불꽃': 'Fire',
      '물': 'Water',
      '풀': 'Grass',
      '전기': 'Electric',
      '얼음': 'Ice',
      '격투': 'Fighting',
      '독': 'Poison',
      '땅': 'Ground',
      '비행': 'Flying',
      '에스퍼': 'Psychic',
      '벌레': 'Bug',
      '바위': 'Rock',
      '고스트': 'Ghost',
      '드래곤': 'Dragon',
      '강철': 'Steel',
      '악': 'Dark',
      '페어리': 'Fairy',
      '스텔라': 'Stellar',
    };
    return typeMapInverse[koType] || koType;
  }
}

export const translator = new TranslatorService();
