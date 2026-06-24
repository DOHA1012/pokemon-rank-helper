import React, { useState, useEffect } from 'react';
import type { PartyPokemon } from './MyParty';
import { translator } from '../services/translator';
import type { PokemonData } from '../services/translator';
import { calculateDamage } from '../services/damageCalc';
import type { CalcPokemonOptions, CalcFieldOptions } from '../services/damageCalc';
import { estimateOpponentEVs } from '../utils/evEstimator';
import type { EVCandidate } from '../utils/evEstimator';
import { Shield, Zap, Flame, Eye, Plus, Minus } from 'lucide-react';

interface BattleDashboardProps {
  party: PartyPokemon[];
  detectedOpponentName: string;
  detectedMove: string;
  myHpPercent: number;
  oppHpPercent: number;
}

export const BattleDashboard: React.FC<BattleDashboardProps> = ({
  party,
  detectedOpponentName,
  detectedMove,
  myHpPercent,
  oppHpPercent,
}) => {
  // Active Pokemon IDs/Names
  const [activeMyId, setActiveMyId] = useState<string>('');
  const [activeOppName, setActiveOppName] = useState<string>('망나뇽');
  const [oppSearchTerm, setOppSearchTerm] = useState('');
  const [oppSuggestions, setOppSuggestions] = useState<PokemonData[]>([]);

  // Opponent Setup
  const [oppItem, setOppItem] = useState('생명의구슬');
  const [oppAbility, setOppAbility] = useState('멀티스케일');
  const [oppTera] = useState('');
  const [oppBulkTemplate, setOppBulkTemplate] = useState<'h4' | 'h252_neutral' | 'h252_defensive' | 'h252_spdef'>('h252_neutral');

  // Stats Boosts (stages from -6 to +6)
  const [myBoosts, setMyBoosts] = useState({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0 });
  const [oppBoosts, setOppBoosts] = useState({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0 });

  // Field Conditions
  const [fieldOpts] = useState<CalcFieldOptions>({
    weather: undefined,
    terrain: undefined,
    isReflect: false,
    isLightScreen: false,
    isAuroraVeil: false,
    isHelpingHand: false,
    isCritical: false,
  });

  // PP Tracker State
  const [oppMoves, setOppMoves] = useState<string[]>([]);
  const [oppMovesPP, setOppMovesPP] = useState<Record<string, number>>({});

  // EV Estimator State
  const [observedDamageMin, setObservedDamageMin] = useState(0);
  const [evCandidates, setEvCandidates] = useState<EVCandidate[]>([]);
  const [lastEstimateTriggerMove, setLastEstimateTriggerMove] = useState('');

  // Sync activeMyId if party changes
  useEffect(() => {
    if (party.length > 0 && !activeMyId) {
      setActiveMyId(party[0].id);
    }
  }, [party, activeMyId]);

  // Sync detected opponent name from OCR
  useEffect(() => {
    if (detectedOpponentName) {
      setActiveOppName(detectedOpponentName);
      setOppSearchTerm(detectedOpponentName);
      // Reset opponent moves when a new opponent enters
      setOppMoves([]);
      setOppMovesPP({});
      setEvCandidates([]);
    }
  }, [detectedOpponentName]);

  // Sync detected moves from OCR PP tracker
  useEffect(() => {
    if (detectedMove && !oppMoves.includes(detectedMove)) {
      handleAddOpponentMove(detectedMove);
    } else if (detectedMove && oppMoves.includes(detectedMove)) {
      // decrement PP
      handleUsePP(detectedMove);
    }
  }, [detectedMove]);

  // Get current active My Pokemon
  const myPoke = party.find(p => p.id === activeMyId);

  // Get opponent base info
  const oppPokeInfo = translator.getPokemonByKo(activeOppName);

  // Helper to generate defender stats options based on chosen template
  const getDefenderOpts = (): CalcPokemonOptions => {
    if (!oppPokeInfo) return { level: 50 };

    let evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    let nature = 'Serious';

    switch (oppBulkTemplate) {
      case 'h4':
        evs = { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        break;
      case 'h252_neutral':
        evs = { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
        break;
      case 'h252_defensive':
        evs = { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 };
        nature = 'Bold';
        break;
      case 'h252_spdef':
        evs = { hp: 252, atk: 0, def: 0, spa: 0, spd: 252, spe: 0 };
        nature = 'Calm';
        break;
    }

    return {
      level: 50,
      evs,
      nature,
      item: oppItem,
      ability: oppAbility,
      teraType: oppTera,
      boosts: oppBoosts,
    };
  };

  // Get My Pokemon options
  const getAttackerOpts = (): CalcPokemonOptions => {
    if (!myPoke) return { level: 50 };
    return {
      level: myPoke.level,
      actualStats: myPoke.actualStats,
      evs: myPoke.evs,
      ivs: myPoke.ivs,
      nature: myPoke.nature,
      item: myPoke.item,
      ability: myPoke.ability,
      boosts: myBoosts,
    };
  };

  // Opponent name lookup input
  const handleOppSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setOppSearchTerm(val);
    if (val.trim() === '') {
      setOppSuggestions([]);
      return;
    }
    const all = translator.getAllPokemonList();
    const filtered = all.filter(p => p.name_ko.includes(val) || p.name_en.toLowerCase().includes(val.toLowerCase())).slice(0, 8);
    setOppSuggestions(filtered);
  };

  const handleSelectOpponent = (p: PokemonData) => {
    setActiveOppName(p.name_ko);
    setOppSearchTerm(p.name_ko);
    setOppSuggestions([]);
    setOppMoves([]);
    setOppMovesPP({});
    setEvCandidates([]);
    
    // Auto populate common ability/item if present
    setOppAbility('');
    setOppItem('');
  };

  // Add a move to Opponent used moves list
  const handleAddOpponentMove = (moveKo: string) => {
    if (!moveKo || oppMoves.includes(moveKo)) return;
    const mInfo = translator.getMoveByKo(moveKo);
    if (!mInfo) return;

    setOppMoves(prev => [...prev, moveKo]);
    setOppMovesPP(prev => ({
      ...prev,
      [moveKo]: mInfo.pp
    }));
  };

  // Remove a move from Opponent used moves list
  const handleRemoveOpponentMove = (moveKo: string) => {
    setOppMoves(prev => prev.filter(m => m !== moveKo));
    const newPP = { ...oppMovesPP };
    delete newPP[moveKo];
    setOppMovesPP(newPP);
  };

  // Use PP of an opponent move
  const handleUsePP = (moveKo: string) => {
    if (oppMovesPP[moveKo] !== undefined && oppMovesPP[moveKo] > 0) {
      setOppMovesPP(prev => ({
        ...prev,
        [moveKo]: prev[moveKo] - 1
      }));
    }
  };

  // Add PP back to an opponent move
  const handleAddPP = (moveKo: string) => {
    const mInfo = translator.getMoveByKo(moveKo);
    if (mInfo && oppMovesPP[moveKo] !== undefined && oppMovesPP[moveKo] < mInfo.pp) {
      setOppMovesPP(prev => ({
        ...prev,
        [moveKo]: prev[moveKo] + 1
      }));
    }
  };

  // Estimate opponent EVs based on HP change
  const handleEstimateEVs = (myMoveKo: string) => {
    if (!myPoke || !oppPokeInfo) return;
    
    // Calculate the difference in Opponent HP from pixel scanner
    // If the user knows they did, say, exactly 55% damage, we can run EV estimation
    // Let's assume the user enters the damage percentage, or we can use the HP bar delta!
    // HP bar delta: we can compare the previous HP% and current HP%
    const damagePercent = observedDamageMin; // we let user type/fine-tune it
    if (damagePercent <= 0) {
      alert('닳은 체력 비율(%)을 입력해 주세요.');
      return;
    }

    const minDmgPercent = Math.max(0.1, damagePercent - 2);
    const maxDmgPercent = Math.min(100, damagePercent + 2);

    const candidates = estimateOpponentEVs(
      myPoke.species,
      getAttackerOpts(),
      activeOppName,
      myMoveKo,
      minDmgPercent,
      maxDmgPercent,
      fieldOpts,
      oppItem
    );

    setEvCandidates(candidates);
    setLastEstimateTriggerMove(myMoveKo);
  };

  // Calculate speed value for a Pokemon
  const getSpeedValue = (
    baseSpeed: number,
    ev: number,
    natureMod: number,
    item: string,
    boost: number,
    tailwind: boolean
  ): number => {
    // 1. Calculate raw stat at lv 50 (assuming IV 31)
    let stat = Math.floor(((2 * baseSpeed + 31 + Math.floor(ev / 4)) * 50) / 100) + 5;
    stat = Math.floor(stat * natureMod);

    // 2. Apply boosts stages (-6 to +6)
    const boostMultiplier = boost >= 0 ? (2 + boost) / 2 : 2 / (2 - boost);
    stat = Math.floor(stat * boostMultiplier);

    // 3. Apply Choice Scarf item
    const normalizedItem = translator.translateItemKoToEn(item) || item;
    if (normalizedItem === 'Choice Scarf') {
      stat = Math.floor(stat * 1.5);
    }

    // 4. Apply Tailwind
    if (tailwind) {
      stat = stat * 2;
    }

    return stat;
  };

  // Compile Speed Ranges comparison list
  const getSpeedLineList = () => {
    const list: { label: string; speed: number; isMy: boolean }[] = [];

    // Add My Pokemon speed
    if (myPoke) {
      const myBase = translator.getPokemonByKo(myPoke.species)?.stats.spe || 50;
      
      // Check nature modifier for Spe
      let mySpeNature = 1.0;
      if (myPoke.nature === 'Timid' || myPoke.nature === 'Jolly' || myPoke.nature === 'Hasty' || myPoke.nature === 'Naive') {
        mySpeNature = 1.1;
      } else if (myPoke.nature === 'Brave' || myPoke.nature === 'Relaxed' || myPoke.nature === 'Quiet' || myPoke.nature === 'Sassy') {
        mySpeNature = 0.9;
      }

      const mySpeed = getSpeedValue(
        myBase,
        myPoke.evs.spe,
        mySpeNature,
        myPoke.item,
        myBoosts.spe,
        fieldOpts.weather === 'Strong Winds' // assuming wind (or we can add tailwind flag)
      );

      list.push({
        label: `내 ${myPoke.species} (현재 속도)`,
        speed: mySpeed,
        isMy: true
      });
    }

    // Add Opponent Possible Speed Ranges
    if (oppPokeInfo) {
      const oppBase = oppPokeInfo.stats.spe;

      // 1. 최저속 (0 IV, 0 EV, 하락 성격)
      const minSpeed = getSpeedValue(oppBase, 0, 0.9, '', oppBoosts.spe, false);
      list.push({ label: `상대 ${activeOppName} (최저속)`, speed: minSpeed, isMy: false });

      // 2. 무보정 준속 (31 IV, 0 EV, 보정 없음)
      const neutralSpeed = getSpeedValue(oppBase, 0, 1.0, '', oppBoosts.spe, false);
      list.push({ label: `상대 ${activeOppName} (무보정)`, speed: neutralSpeed, isMy: false });

      // 3. 준속 극보정 (31 IV, 252 EV, 보정 없음)
      const semiMaxSpeed = getSpeedValue(oppBase, 252, 1.0, '', oppBoosts.spe, false);
      list.push({ label: `상대 ${activeOppName} (준속 252)`, speed: semiMaxSpeed, isMy: false });

      // 4. 최속 극보정 (31 IV, 252 EV, 상승 성격)
      const maxSpeed = getSpeedValue(oppBase, 252, 1.1, '', oppBoosts.spe, false);
      list.push({ label: `상대 ${activeOppName} (최속)`, speed: maxSpeed, isMy: false });

      // 5. 최속 스카프 (31 IV, 252 EV, 상승 성격 + 구애스카프)
      const scarfSpeed = getSpeedValue(oppBase, 252, 1.1, 'Choice Scarf', oppBoosts.spe, false);
      list.push({ label: `상대 ${activeOppName} (최속 스카프)`, speed: scarfSpeed, isMy: false });
    }

    // Sort by Speed descending
    return list.sort((a, b) => b.speed - a.speed);
  };

  const speedLine = getSpeedLineList();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* 1. MATCHUP SUMMARY */}
      <div className="glass-card" style={{ padding: '20px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px 1fr', alignItems: 'center', gap: '20px' }}>
          
          {/* My Pokemon Active Info */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', flexDirection: 'row-reverse', textAlign: 'right' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
                {myPoke && (
                  <>
                    <span style={{ fontWeight: '800', fontSize: '1.25rem' }}>{myPoke.species}</span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Lv.{myPoke.level}</span>
                  </>
                )}
              </div>
              
              {/* HP Bar */}
              <div style={{ marginTop: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>내 체력</span>
                  <span style={{ fontWeight: 'bold' }}>{myHpPercent}%</span>
                </div>
                <div style={{ height: '8px', width: '100%', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div 
                    style={{ 
                      height: '100%', 
                      width: `${myHpPercent}%`, 
                      background: myHpPercent > 50 ? 'var(--accent-green)' : myHpPercent > 20 ? 'var(--accent-yellow)' : 'var(--accent-red)',
                      transition: 'width 0.3s ease'
                    }} 
                  />
                </div>
              </div>

              {/* Boost Controls */}
              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '10px', flexWrap: 'wrap' }}>
                {(['atk', 'def', 'spa', 'spd', 'spe'] as const).map((stat) => (
                  <div key={stat} style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem' }}>
                    <span style={{ textTransform: 'uppercase', marginRight: '4px', color: 'var(--text-secondary)' }}>{stat}</span>
                    <button 
                      onClick={() => setMyBoosts(prev => ({ ...prev, [stat]: Math.max(-6, prev[stat] - 1) }))}
                      style={{ padding: '0 4px', background: 'transparent', boxShadow: 'none' }}
                    >
                      -
                    </button>
                    <span style={{ margin: '0 2px', fontWeight: 'bold', color: myBoosts[stat] > 0 ? 'var(--accent-green)' : myBoosts[stat] < 0 ? 'var(--accent-red)' : 'inherit' }}>
                      {myBoosts[stat] > 0 ? `+${myBoosts[stat]}` : myBoosts[stat]}
                    </span>
                    <button 
                      onClick={() => setMyBoosts(prev => ({ ...prev, [stat]: Math.min(6, prev[stat] + 1) }))}
                      style={{ padding: '0 4px', background: 'transparent', boxShadow: 'none' }}
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* VS Divider */}
          <div style={{ textAlign: 'center' }}>
            <span style={{ fontSize: '1.5rem', fontWeight: '900', color: 'rgba(255,255,255,0.15)', letterSpacing: '4px' }}>VS</span>
          </div>

          {/* Opponent Pokemon Active Info */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', position: 'relative' }}>
                <input 
                  type="text" 
                  value={oppSearchTerm}
                  onChange={handleOppSearch}
                  placeholder="상대 포켓몬 검색"
                  style={{ fontWeight: 'bold', fontSize: '1.1rem', padding: '4px 8px', width: '160px', background: 'transparent', border: '1px solid transparent' }}
                  onFocus={() => setOppSearchTerm('')}
                />
                <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Lv.50</span>
                
                {oppSuggestions.length > 0 && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, zIndex: 10, background: '#161d2a', border: '1px solid var(--border-color)', borderRadius: '4px', width: '180px', maxHeight: '160px', overflowY: 'auto' }}>
                    {oppSuggestions.map(p => (
                      <div 
                        key={p.id} 
                        onClick={() => handleSelectOpponent(p)}
                        style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.02)' }}
                      >
                        {p.name_ko}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* HP Bar */}
              <div style={{ marginTop: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '4px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>상대 체력</span>
                  <span style={{ fontWeight: 'bold' }}>{oppHpPercent}%</span>
                </div>
                <div style={{ height: '8px', width: '100%', background: 'rgba(255,255,255,0.08)', borderRadius: '4px', overflow: 'hidden' }}>
                  <div 
                    style={{ 
                      height: '100%', 
                      width: `${oppHpPercent}%`, 
                      background: oppHpPercent > 50 ? 'var(--accent-green)' : oppHpPercent > 20 ? 'var(--accent-yellow)' : 'var(--accent-red)',
                      transition: 'width 0.3s ease'
                    }} 
                  />
                </div>
              </div>

              {/* Opponent Boost Controls */}
              <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-start', marginTop: '10px', flexWrap: 'wrap' }}>
                {(['atk', 'def', 'spa', 'spd', 'spe'] as const).map((stat) => (
                  <div key={stat} style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.75rem' }}>
                    <span style={{ textTransform: 'uppercase', marginRight: '4px', color: 'var(--text-secondary)' }}>{stat}</span>
                    <button 
                      onClick={() => setOppBoosts(prev => ({ ...prev, [stat]: Math.max(-6, prev[stat] - 1) }))}
                      style={{ padding: '0 4px', background: 'transparent', boxShadow: 'none' }}
                    >
                      -
                    </button>
                    <span style={{ margin: '0 2px', fontWeight: 'bold', color: oppBoosts[stat] > 0 ? 'var(--accent-green)' : oppBoosts[stat] < 0 ? 'var(--accent-red)' : 'inherit' }}>
                      {oppBoosts[stat] > 0 ? `+${oppBoosts[stat]}` : oppBoosts[stat]}
                    </span>
                    <button 
                      onClick={() => setOppBoosts(prev => ({ ...prev, [stat]: Math.min(6, prev[stat] + 1) }))}
                      style={{ padding: '0 4px', background: 'transparent', boxShadow: 'none' }}
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* My Party Picker Quickbar */}
        <div style={{ display: 'flex', gap: '10px', marginTop: '20px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '15px' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', alignSelf: 'center' }}>내 출전 포켓몬 선택:</span>
          {party.map(p => (
            <button 
              key={p.id}
              onClick={() => setActiveMyId(p.id)}
              className={activeMyId === p.id ? '' : 'secondary'}
              style={{ padding: '6px 12px', fontSize: '0.85rem' }}
            >
              {p.species}
            </button>
          ))}
        </div>
      </div>

      {/* 2. MAIN BATTLE WORKSPACE GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: '3fr 2fr', gap: '20px' }}>
        
        {/* Left Side: Calculations & EV Estimates */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Move Damage Ranges */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
              <Flame size={18} color="var(--type-fire)" />
              내 기술 데미지 계산 및 난수 타수
            </h4>

            {/* Target Opponent Bulk Selector */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '15px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>상대 예상 샘플:</span>
              {(['h4', 'h252_neutral', 'h252_defensive', 'h252_spdef'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setOppBulkTemplate(t)}
                  className={oppBulkTemplate === t ? '' : 'secondary'}
                  style={{ padding: '4px 8px', fontSize: '0.75rem', borderRadius: '4px' }}
                >
                  {t === 'h4' ? 'H4 극보정 X' : t === 'h252_neutral' ? 'H252 보정' : t === 'h252_defensive' ? 'H252 대담(방어)' : 'H252 차분(특방)'}
                </button>
              ))}
            </div>

            {myPoke && myPoke.moves.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {myPoke.moves.map((moveKo, idx) => {
                  const mInfo = translator.getMoveByKo(moveKo);
                  if (!mInfo) return null;
                  
                  // Calculate damage
                  const result = calculateDamage(
                    myPoke.species,
                    getAttackerOpts(),
                    activeOppName,
                    getDefenderOpts(),
                    moveKo,
                    fieldOpts
                  );

                  return (
                    <div 
                      key={idx} 
                      className="glass-card" 
                      style={{ 
                        padding: '12px 15px', 
                        background: 'rgba(255,255,255,0.01)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 'bold' }}>{moveKo}</span>
                          <span 
                            className="type-badge" 
                            style={{ 
                              background: `var(--type-${mInfo.type.toLowerCase()})`,
                              fontSize: '0.6rem',
                              padding: '1px 5px'
                            }}
                          >
                            {translator.translateTypeEnToKo(mInfo.type)}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                            {mInfo.category_ko} / 위력 {mInfo.power}
                          </span>
                        </div>
                        
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ fontSize: '0.8rem', background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: '4px' }}>
                            {result.ohkoChanceText}
                          </span>
                          <button 
                            onClick={() => handleEstimateEVs(moveKo)} 
                            style={{ padding: '3px 8px', fontSize: '0.7rem', background: 'var(--accent-blue)' }}
                          >
                            노력치 추정
                          </button>
                        </div>
                      </div>

                      {/* Visual Damage Range Bar */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                        <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.05)', borderRadius: '3px', position: 'relative' }}>
                          {/* Min to Max Range block */}
                          <div 
                            style={{ 
                              position: 'absolute',
                              left: `${Math.min(100, result.minPercent)}%`,
                              width: `${Math.max(2, Math.min(100, result.maxPercent) - Math.min(100, result.minPercent))}%`,
                              height: '100%',
                              background: result.minPercent >= 100 ? 'var(--accent-green)' : 'var(--primary)',
                              borderRadius: '3px'
                            }}
                          />
                        </div>
                        <span style={{ fontSize: '0.8rem', fontWeight: 'bold', width: '120px', textAlign: 'right' }}>
                          {result.minPercent}% ~ {result.maxPercent}%
                        </span>
                      </div>
                      
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        데미지 실수치: {result.rollsText} (상대 HP {oppPokeInfo ? Math.floor(((2 * oppPokeInfo.stats.hp + 31 + Math.floor((oppBulkTemplate.includes('h252') ? 252 : 4) / 4)) * 50) / 100) + 60 : 100} 기준)
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>내 포켓몬 정보나 기술이 등록되지 않았습니다.</p>
            )}
          </div>

          {/* EV Estimator Results */}
          {evCandidates.length > 0 && (
            <div className="glass-card" style={{ padding: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
                <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Shield size={18} color="var(--accent-blue)" />
                  노력치 분배 추정 ({lastEstimateTriggerMove} 기반)
                </h4>
                
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>닳은 체력 비율 입력:</span>
                  <input 
                    type="number" 
                    value={observedDamageMin} 
                    onChange={(e) => setObservedDamageMin(Number(e.target.value))}
                    style={{ width: '60px', padding: '2px 6px', textAlign: 'center', fontSize: '0.8rem' }}
                  />
                  <span style={{ fontSize: '0.8rem' }}>%</span>
                  <button 
                    onClick={() => handleEstimateEVs(lastEstimateTriggerMove)} 
                    style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                  >
                    갱신
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '200px', overflowY: 'auto' }}>
                {evCandidates.map((cand, idx) => (
                  <div 
                    key={idx} 
                    style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      fontSize: '0.85rem', 
                      background: idx === 0 ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.02)',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      borderLeft: idx === 0 ? '3px solid var(--primary)' : '3px solid transparent'
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 'bold' }}>
                        H {cand.hpEv} ({cand.hpStat}) / 耐 {cand.defenseEv} ({cand.defenseStat})
                      </span>
                      <span style={{ marginLeft: '10px', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        성격 보정: {cand.natureName}
                      </span>
                    </div>
                    <div style={{ fontWeight: 'bold', color: 'var(--primary)' }}>
                      예상 데미지: {cand.minPercent}% ~ {cand.maxPercent}% (오차 {cand.deviation.toFixed(1)}%)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Right Side: Speed Checker & PP Tracker */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          {/* Speed Checker */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
              <Zap size={18} color="var(--type-electric)" />
              실시간 스피드 라인 비교
            </h4>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderLeft: '2px solid rgba(255,255,255,0.08)', paddingLeft: '15px', marginLeft: '5px' }}>
              {speedLine.map((item, idx) => (
                <div 
                  key={idx} 
                  style={{ 
                    position: 'relative',
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center',
                    background: item.isMy ? 'rgba(99, 102, 241, 0.12)' : 'rgba(255,255,255,0.02)',
                    border: item.isMy ? '1px solid rgba(99, 102, 241, 0.3)' : '1px solid transparent',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '0.8rem'
                  }}
                >
                  {/* Indicator Dot on line */}
                  <div 
                    style={{ 
                      position: 'absolute',
                      left: '-19px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: item.isMy ? 'var(--primary)' : 'var(--accent-red)'
                    }} 
                  />
                  
                  <span style={{ fontWeight: item.isMy ? 'bold' : 'normal' }}>{item.label}</span>
                  <span style={{ fontWeight: 'bold', color: item.isMy ? 'var(--primary)' : 'var(--text-primary)' }}>
                    {item.speed}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* PP Tracker */}
          <div className="glass-card" style={{ padding: '20px' }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '15px' }}>
              <Eye size={18} color="var(--type-ghost)" />
              상대 포켓몬 PP 트래커
            </h4>

            {/* Quick Add Move */}
            <div style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
              <select 
                onChange={(e) => {
                  if (e.target.value) {
                    handleAddOpponentMove(e.target.value);
                    e.target.value = '';
                  }
                }}
                style={{ width: '100%', fontSize: '0.8rem', padding: '4px' }}
              >
                <option value="">+ 사용된 상대 기술 추가</option>
                {translator.getAllMovesList().slice(0, 200).map(m => (
                  <option key={m.id} value={m.name_ko}>{m.name_ko}</option>
                ))}
              </select>
            </div>

            {oppMoves.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', textAlign: 'center', padding: '10px 0' }}>
                감지되거나 사용된 상대 기술이 없습니다.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {oppMoves.map((moveKo) => {
                  const mInfo = translator.getMoveByKo(moveKo);
                  const currentPP = oppMovesPP[moveKo] ?? 5;
                  const maxPP = mInfo ? mInfo.pp : 5;

                  return (
                    <div 
                      key={moveKo} 
                      style={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center',
                        background: 'rgba(0,0,0,0.15)',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        fontSize: '0.8rem'
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontWeight: 'bold' }}>{moveKo}</span>
                        {mInfo && (
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>
                            {translator.translateTypeEnToKo(mInfo.type)} / 위력 {mInfo.power}
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button 
                          onClick={() => handleUsePP(moveKo)}
                          style={{ padding: '2px 6px', fontSize: '0.75rem', background: 'rgba(255,255,255,0.06)' }}
                        >
                          <Minus size={12} />
                        </button>
                        <span 
                          style={{ 
                            fontWeight: 'bold', 
                            minWidth: '35px', 
                            textAlign: 'center',
                            color: currentPP === 0 ? 'var(--accent-red)' : currentPP <= 3 ? 'var(--accent-yellow)' : 'inherit'
                          }}
                        >
                          {currentPP} / {maxPP}
                        </span>
                        <button 
                          onClick={() => handleAddPP(moveKo)}
                          style={{ padding: '2px 6px', fontSize: '0.75rem', background: 'rgba(255,255,255,0.06)' }}
                        >
                          <Plus size={12} />
                        </button>
                        
                        <button 
                          onClick={() => handleRemoveOpponentMove(moveKo)} 
                          className="danger" 
                          style={{ padding: '2px 4px', fontSize: '0.7rem', background: 'transparent', color: 'var(--accent-red)' }}
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

      </div>

    </div>
  );
};
export default BattleDashboard;
