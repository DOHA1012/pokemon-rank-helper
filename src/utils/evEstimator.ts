import { calculateDamage } from '../services/damageCalc';
import type { CalcPokemonOptions, CalcFieldOptions } from '../services/damageCalc';
import { translator } from '../services/translator';

export interface EVCandidate {
  hpEv: number;
  defenseEv: number; // Def EV if physical, SpD EV if special
  natureModifier: 0.9 | 1.0 | 1.1; // for defense
  natureName: string; // e.g. "상승(+10%)", "무보정", "하락(-10%)"
  minPercent: number;
  maxPercent: number;
  hpStat: number;
  defenseStat: number;
  averagePercent: number;
  deviation: number; // absolute difference from observed average
}

/**
 * Estimates the opponent's EV spread based on observed damage percentage.
 * 
 * @param attackerName Attacker Pokemon Korean name
 * @param attackerOpts Attacker options
 * @param defenderName Defender (opponent) Pokemon Korean name
 * @param moveName Move Korean name
 * @param observedMin Observed minimum damage percent (0-100)
 * @param observedMax Observed maximum damage percent (0-100)
 * @param fieldOpts Field options
 * @param defenderItem Optional defender item (English or Korean)
 */
export const estimateOpponentEVs = (
  attackerName: string,
  attackerOpts: CalcPokemonOptions,
  defenderName: string,
  moveName: string,
  observedMin: number,
  observedMax: number,
  fieldOpts: CalcFieldOptions = {},
  defenderItem?: string
): EVCandidate[] => {
  const moveData = translator.getMoveByKo(moveName);
  if (!moveData) return [];

  const isSpecial = moveData.category === 'special';
  const defStatKey = isSpecial ? 'spd' : 'def';
  
  // Get base stats for defender to calculate HP/Def stats
  const defPokemon = translator.getPokemonByKo(defenderName);
  if (!defPokemon) return [];

  const baseHp = defPokemon.stats.hp;
  const baseDef = defPokemon.stats[defStatKey];

  const candidates: EVCandidate[] = [];
  const observedAvg = (observedMin + observedMax) / 2;

  // Search space
  // HP EVs: commonly 0, 4, or 252, but we can check steps of 4 or 8 to keep search space smaller but dense.
  // Let's check common HP EV configurations to avoid noise, or check every 8 EVs.
  // Checking every 8 EVs (32 steps) is very fast and precise!
  const hpEvsToCheck = [0, 4, 12, 20, 28, 36, 44, 52, 60, 68, 76, 84, 92, 100, 108, 116, 124, 132, 140, 148, 156, 164, 172, 180, 188, 196, 204, 212, 220, 228, 236, 244, 252];
  const defEvsToCheck = [0, 4, 12, 20, 28, 36, 44, 52, 60, 68, 76, 84, 92, 100, 108, 116, 124, 132, 140, 148, 156, 164, 172, 180, 188, 196, 204, 212, 220, 228, 236, 244, 252];
  
  const natureMods: (0.9 | 1.0 | 1.1)[] = [0.9, 1.0, 1.1];

  // Try all combinations
  for (const hpEv of hpEvsToCheck) {
    for (const defEv of defEvsToCheck) {
      if (hpEv + defEv > 508) continue; // standard competitive limit

      for (const natureMod of natureMods) {
        // Build candidate defender options
        // We use a dummy English nature name that matches the modifier
        let nature = 'Serious'; // neutral (1.0)
        let natureName = '무보정';
        
        if (natureMod === 1.1) {
          nature = isSpecial ? 'Calm' : 'Bold'; // +SpD or +Def
          natureName = '상승(+10%)';
        } else if (natureMod === 0.9) {
          nature = isSpecial ? 'Naughty' : 'Timid'; // -SpD or -Def (examples)
          natureName = '하락(-10%)';
        }

        const candidateDefenderOpts: CalcPokemonOptions = {
          level: 50,
          evs: {
            hp: hpEv,
            atk: 0,
            def: isSpecial ? 0 : defEv,
            spa: 0,
            spd: isSpecial ? defEv : 0,
            spe: 0,
          },
          nature,
          item: defenderItem,
        };

        const result = calculateDamage(
          attackerName,
          attackerOpts,
          defenderName,
          candidateDefenderOpts,
          moveName,
          fieldOpts
        );

        // Check if calculated damage range overlaps with observed range
        const calcMin = result.minPercent;
        const calcMax = result.maxPercent;

        // Overlap check
        if (calcMin <= observedMax && calcMax >= observedMin) {
          const calcAvg = (calcMin + calcMax) / 2;
          const deviation = Math.abs(calcAvg - observedAvg);

          // Calculate final stats for display
          const hpStat = baseHp === 1 ? 1 : Math.floor(((2 * baseHp + 31 + Math.floor(hpEv / 4)) * 50) / 100) + 60;
          const defStat = Math.floor((Math.floor(((2 * baseDef + 31 + Math.floor(defEv / 4)) * 50) / 100) + 5) * natureMod);

          candidates.push({
            hpEv,
            defenseEv: defEv,
            natureModifier: natureMod,
            natureName,
            minPercent: calcMin,
            maxPercent: calcMax,
            hpStat,
            defenseStat: defStat,
            averagePercent: calcAvg,
            deviation
          });
        }
      }
    }
  }

  // Sort candidates by deviation (closest match first)
  candidates.sort((a, b) => a.deviation - b.deviation);

  // Return top 15 most likely candidates
  return candidates.slice(0, 15);
};
