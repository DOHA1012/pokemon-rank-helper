import { translator } from '../services/translator';

export interface SolvedEVs {
  nature: string;
  evs: {
    hp: number;
    atk: number;
    def: number;
    spa: number;
    spd: number;
    spe: number;
  };
  ivs: {
    hp: number;
    atk: number;
    def: number;
    spa: number;
    spd: number;
    spe: number;
  };
}

// 25 Natures and their stat modifiers
// format: [nature_name_en, nature_name_ko, increased_stat, decreased_stat]
// stats: hp=0, atk=1, def=2, spa=3, spd=4, spe=5
export const NATURES: [string, string, string | null, string | null][] = [
  ['Hardy', '수줍음', null, null],
  ['Lonely', '외로움', 'atk', 'def'],
  ['Brave', '용감', 'atk', 'spe'],
  ['Adamant', '고집', 'atk', 'spa'],
  ['Naughty', '개구쟁이', 'atk', 'spd'],
  ['Bold', '대담', 'def', 'atk'],
  ['Docile', '온순', null, null],
  ['Relaxed', '무사태평', 'def', 'spe'],
  ['Impish', '장난꾸러기', 'def', 'spa'],
  ['Lax', '느긋한', 'def', 'spd'],
  ['Timid', '겁쟁이', 'spe', 'atk'],
  ['Hasty', '성급', 'spe', 'def'],
  ['Serious', '진지', null, null],
  ['Jolly', '명랑', 'spe', 'spa'],
  ['Naive', '천진난만', 'spe', 'spd'],
  ['Modest', '조심', 'spa', 'atk'],
  ['Mild', '의젓한', 'spa', 'def'],
  ['Quiet', '냉정', 'spa', 'spe'],
  ['Bashful', '수줍음', null, null], // Note: Hardy, Docile, Serious, Bashful, Quirky are neutral
  ['Rash', '덜렁이', 'spa', 'spd'],
  ['Calm', '차분', 'spd', 'atk'],
  ['Gentle', '얌전', 'spd', 'def'],
  ['Sassy', '건방', 'spd', 'spe'],
  ['Careful', '신중', 'spd', 'spa'],
  ['Quirky', '변덕', null, null]
];

// Helper to calculate stat at Level 50
export const calculateStatLvl50 = (
  statName: string,
  base: number,
  iv: number,
  ev: number,
  natureMod: number
): number => {
  if (statName === 'hp') {
    if (base === 1) return 1; // Shedinja
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * 50) / 100) + 50 + 10;
  }
  const raw = Math.floor(((2 * base + iv + Math.floor(ev / 4)) * 50) / 100) + 5;
  return Math.floor(raw * natureMod);
};

// Solves EVs and Nature given a pokemon's name (Korean) and its actual stats
export const solveEVsAndNature = (
  koName: string,
  actualStats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number }
): SolvedEVs | null => {
  const p = translator.getPokemonByKo(koName);
  if (!p) return null;

  const baseStats = p.stats;

  // We will check combinations of standard IVs (mostly 31, but 0 for speed/attack)
  // Options for IVs:
  // - Speed: 31 or 0 (for Trick Room)
  // - Attack: 31 or 0 (for special attackers to minimize foul play damage)
  // - Others: always 31
  const speIvOptions = [31, 0];
  const atkIvOptions = [31, 0];

  let bestSolution: SolvedEVs | null = null;
  let minEvSum = Infinity;

  // Try all possible IV configurations
  for (const speIv of speIvOptions) {
    for (const atkIv of atkIvOptions) {
      const ivs = { hp: 31, atk: atkIv, def: 31, spa: 31, spd: 31, spe: speIv };

      // Iterate through all 25 natures
      for (const [natureEn, , incStat, decStat] of NATURES) {
        const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        let isValid = true;

        // 1. Solve HP
        if (p.stats.hp === 1) {
          evs.hp = 0;
        } else {
          // HP = base + 75 + ev/8  (assuming IV 31)
          // ev = (HP - base - 75) * 8
          const targetEv = (actualStats.hp - baseStats.hp - 75) * 8;
          evs.hp = Math.round(targetEv / 4) * 4;
          if (evs.hp < 0 || evs.hp > 252) isValid = false;
        }

        // 2. Solve other stats
        const statKeys = ['atk', 'def', 'spa', 'spd', 'spe'] as const;
        for (const key of statKeys) {
          if (!isValid) break;

          const base = baseStats[key];
          const iv = ivs[key];
          const actual = actualStats[key];

          let natureMod = 1.0;
          if (incStat === key) natureMod = 1.1;
          if (decStat === key) natureMod = 0.9;

          // Stat = floor( (base + iv/2 + ev/8 + 5) * natureMod )
          // Let's search for an EV in [0, 252] (multiple of 4) that matches the actual stat
          let foundEv: number | null = null;
          for (let evVal = 0; evVal <= 252; evVal += 4) {
            const computed = calculateStatLvl50(key, base, iv, evVal, natureMod);
            if (computed === actual) {
              foundEv = evVal;
              break;
            }
          }

          if (foundEv !== null) {
            evs[key] = foundEv;
          } else {
            isValid = false;
          }
        }

        if (isValid) {
          const sum = evs.hp + evs.atk + evs.def + evs.spa + evs.spd + evs.spe;
          if (sum <= 510 && sum < minEvSum) {
            minEvSum = sum;
            bestSolution = {
              nature: natureEn,
              evs: { ...evs },
              ivs: { ...ivs }
            };
          }
        }
      }
    }
  }

  return bestSolution;
};
