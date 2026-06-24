import { calculate, Generations, Pokemon, Move, Field } from '@smogon/calc';
import { translator } from './translator';
import { solveEVsAndNature } from '../utils/evSolver';

const gen = Generations.get(9);

export interface CalcPokemonOptions {
  level?: number;
  actualStats?: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  evs?: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  ivs?: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  nature?: string;
  item?: string; // Korean or English
  ability?: string; // Korean or English
  teraType?: string; // Korean or English
  boosts?: { atk?: number; def?: number; spa?: number; spd?: number; spe?: number };
}

export interface CalcFieldOptions {
  weather?: 'Sun' | 'Rain' | 'Sand' | 'Snow' | 'Harsh Sunshine' | 'Heavy Rain' | 'Strong Winds';
  terrain?: 'Electric' | 'Grassy' | 'Misty' | 'Psychic';
  isReflect?: boolean;
  isLightScreen?: boolean;
  isAuroraVeil?: boolean;
  isHelpingHand?: boolean;
  isCritical?: boolean;
}

export interface DamageCalcResult {
  minDamage: number;
  maxDamage: number;
  minPercent: number;
  maxPercent: number;
  rolls: number[];
  ohkoChanceText: string;
  description: string;
  rollsText: string;
}

// Convert Korean items/abilities/types to English names for Smogon Calc
const toEnglishItem = (itemKo: string | undefined): string | undefined => {
  if (!itemKo) return undefined;
  return translator.translateItemKoToEn(itemKo) || itemKo;
};

const toEnglishAbility = (abilityKo: string | undefined): string | undefined => {
  if (!abilityKo) return undefined;
  return translator.translateAbilityKoToEn(abilityKo) || abilityKo;
};

const toEnglishType = (typeKo: string | undefined): string | undefined => {
  if (!typeKo) return undefined;
  return translator.translateTypeKoToEn(typeKo) || typeKo;
};

// Create a Smogon Pokemon instance from Korean name and options
export const createSmogonPokemon = (koName: string, options: CalcPokemonOptions = {}): Pokemon => {
  const enName = translator.translatePokemonKoToEn(koName) || koName;
  const level = options.level || 50;

  let evs = options.evs || { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  let ivs = options.ivs || { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
  let nature = options.nature || 'Serious';

  // If actualStats are provided but EVs/Nature are not, solve for them!
  if (options.actualStats && !options.evs) {
    const solved = solveEVsAndNature(koName, options.actualStats);
    if (solved) {
      evs = solved.evs;
      ivs = solved.ivs;
      nature = solved.nature;
    }
  }

  const smogonPokemon = new Pokemon(gen, enName, {
    level,
    nature,
    ivs: {
      hp: ivs.hp,
      atk: ivs.atk,
      def: ivs.def,
      spa: ivs.spa,
      spd: ivs.spd,
      spe: ivs.spe,
    },
    evs: {
      hp: evs.hp,
      atk: evs.atk,
      def: evs.def,
      spa: evs.spa,
      spd: evs.spd,
      spe: evs.spe,
    },
    item: toEnglishItem(options.item),
    ability: toEnglishAbility(options.ability),
    teraType: toEnglishType(options.teraType) as any,
  });

  // Apply boosts
  if (options.boosts) {
    if (options.boosts.atk !== undefined) smogonPokemon.boosts.atk = options.boosts.atk;
    if (options.boosts.def !== undefined) smogonPokemon.boosts.def = options.boosts.def;
    if (options.boosts.spa !== undefined) smogonPokemon.boosts.spa = options.boosts.spa;
    if (options.boosts.spd !== undefined) smogonPokemon.boosts.spd = options.boosts.spd;
    if (options.boosts.spe !== undefined) smogonPokemon.boosts.spe = options.boosts.spe;
  }

  return smogonPokemon;
};

// Main damage calculation function
export const calculateDamage = (
  attackerNameKo: string,
  attackerOpts: CalcPokemonOptions,
  defenderNameKo: string,
  defenderOpts: CalcPokemonOptions,
  moveNameKo: string,
  fieldOpts: CalcFieldOptions = {}
): DamageCalcResult => {
  const attacker = createSmogonPokemon(attackerNameKo, attackerOpts);
  const defender = createSmogonPokemon(defenderNameKo, defenderOpts);

  const moveEn = translator.translateMoveKoToEn(moveNameKo) || moveNameKo;
  const move = new Move(gen, moveEn, {
    isCrit: fieldOpts.isCritical || false,
  });

  // Setup Field
  const field = new Field({
    weather: fieldOpts.weather,
    terrain: fieldOpts.terrain,
  });

  if (fieldOpts.isHelpingHand) field.attackerSide.isHelpingHand = true;

  if (fieldOpts.isReflect) field.defenderSide.isReflect = true;
  if (fieldOpts.isLightScreen) field.defenderSide.isLightScreen = true;
  if (fieldOpts.isAuroraVeil) field.defenderSide.isAuroraVeil = true;

  // Run Smogon calculation
  const result = calculate(gen, attacker, defender, move, field);

  // Parse result damage rolls
  // In Smogon, result.damage can be number or number[] (or string in error cases, though rare)
  let rolls: number[] = [];
  if (Array.isArray(result.damage)) {
    rolls = result.damage as number[];
  } else if (typeof result.damage === 'number') {
    rolls = [result.damage];
  } else {
    // If it's 0 or invalid
    rolls = [0];
  }

  const defenderHP = defender.stats.hp;
  const minDamage = rolls[0] || 0;
  const maxDamage = rolls[rolls.length - 1] || 0;

  const minPercent = parseFloat(((minDamage / defenderHP) * 100).toFixed(1));
  const maxPercent = parseFloat(((maxDamage / defenderHP) * 100).toFixed(1));

  // Determine OHKO/2HKO/3HKO chances in Korean
  let ohkoChanceText = '확정 타수 계산불가';
  const desc = result.desc();

  if (minDamage >= defenderHP) {
    ohkoChanceText = '확정 1타 (100%)';
  } else if (maxDamage === 0) {
    ohkoChanceText = '효과 없음 (0%)';
  } else {
    // We can count how many rolls kill the opponent
    const ohkoRolls = rolls.filter((r) => r >= defenderHP).length;
    const ohkoPercent = ((ohkoRolls / rolls.length) * 100).toFixed(1);
    
    if (ohkoRolls > 0) {
      ohkoChanceText = `난수 1타 (${ohkoPercent}%)`;
    } else {
      // Check 2HKO
      // Simple approximation of 2HKO rolls
      let twoHkoRolls = 0;
      let totalPairs = 0;
      for (let i = 0; i < rolls.length; i++) {
        for (let j = 0; j < rolls.length; j++) {
          totalPairs++;
          if (rolls[i] + rolls[j] >= defenderHP) {
            twoHkoRolls++;
          }
        }
      }
      const twoHkoPercent = parseFloat(((twoHkoRolls / totalPairs) * 100).toFixed(1));
      if (twoHkoPercent >= 100) {
        ohkoChanceText = '확정 2타 (100%)';
      } else if (twoHkoPercent > 0) {
        ohkoChanceText = `난수 2타 (${twoHkoPercent}%)`;
      } else {
        // Check 3HKO
        let threeHkoRolls = 0;
        let totalTriplets = 0;
        if (rolls.length <= 16) {
          for (let i = 0; i < rolls.length; i++) {
            for (let j = 0; j < rolls.length; j++) {
              for (let k = 0; k < rolls.length; k++) {
                totalTriplets++;
                if (rolls[i] + rolls[j] + rolls[k] >= defenderHP) {
                  threeHkoRolls++;
                }
              }
            }
          }
          const threeHkoPercent = parseFloat(((threeHkoRolls / totalTriplets) * 100).toFixed(1));
          if (threeHkoPercent >= 100) {
            ohkoChanceText = '확정 3타 (100%)';
          } else if (threeHkoPercent > 0) {
            ohkoChanceText = `난수 3타 (${threeHkoPercent}%)`;
          } else {
            ohkoChanceText = '난수 4타 이상';
          }
        } else {
          ohkoChanceText = '난수 3타 이상';
        }
      }
    }
  }

  // Create rolls string list
  const rollsText = rolls.length > 1 ? rolls.join(', ') : `${minDamage}`;

  return {
    minDamage,
    maxDamage,
    minPercent,
    maxPercent,
    rolls,
    ohkoChanceText,
    description: desc,
    rollsText,
  };
};
