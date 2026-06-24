import React, { useState } from 'react';
import { translator } from '../services/translator';
import type { PokemonData } from '../services/translator';
import { solveEVsAndNature } from '../utils/evSolver';
import screenAnalyzer, { SCREEN_REGIONS } from '../services/screenAnalyzer';
import { Plus, Trash2, Edit2, Upload, Sparkles, Check, Info } from 'lucide-react';

export interface PartyPokemon {
  id: string;
  species: string; // Korean name
  speciesEn: string;
  level: number;
  actualStats: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  ivs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  nature: string;
  natureKo: string;
  item: string;
  ability: string;
  moves: string[]; // Korean names
}

interface MyPartyProps {
  party: PartyPokemon[];
  onUpdateParty: (newParty: PartyPokemon[]) => void;
}

export const MyParty: React.FC<MyPartyProps> = ({ party, onUpdateParty }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredPokemon, setFilteredPokemon] = useState<PokemonData[]>([]);
  
  // Form State
  const [selectedSpecies, setSelectedSpecies] = useState<PokemonData | null>(null);
  const [level, setLevel] = useState(50);
  const [hp, setHp] = useState(100);
  const [atk, setAtk] = useState(100);
  const [def, setDef] = useState(100);
  const [spa, setSpa] = useState(100);
  const [spd, setSpd] = useState(100);
  const [spe, setSpe] = useState(100);
  const [item, setItem] = useState('');
  const [ability, setAbility] = useState('');
  const [moves, setMoves] = useState<string[]>(['', '', '', '']);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState('');

  // Handle name search
  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setSearchTerm(val);
    if (val.trim() === '') {
      setFilteredPokemon([]);
      return;
    }
    const all = translator.getAllPokemonList();
    const filtered = all.filter(p => p.name_ko.includes(val) || p.name_en.toLowerCase().includes(val.toLowerCase())).slice(0, 8);
    setFilteredPokemon(filtered);
  };

  // Select Pokemon from list
  const handleSelectPokemon = (p: PokemonData) => {
    setSelectedSpecies(p);
    setSearchTerm(p.name_ko);
    setFilteredPokemon([]);
    
    // Auto-populate base stats as initial actualStats values (assuming neutral Nature, 0 EV, 31 IV)
    setLevel(50);
    setHp(p.stats.hp + 75); // HP approx at lv 50
    setAtk(p.stats.atk + 20);
    setDef(p.stats.def + 20);
    setSpa(p.stats.spa + 20);
    setSpd(p.stats.spd + 20);
    setSpe(p.stats.spe + 20);
  };

  // OCR Upload File Handler
  const handleScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrLoading(true);
    setOcrError('');

    try {
      const img = new Image();
      img.src = URL.createObjectURL(file);
      await new Promise((resolve) => {
        img.onload = resolve;
      });

      // Create a canvas to draw the uploaded image
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context not available');
      ctx.drawImage(img, 0, 0);

      // Perform OCR
      await screenAnalyzer.initWorker();
      
      // Get Pokemon Name from Summary Screen Name box
      const rawName = await screenAnalyzer.ocrRegion(canvas, SCREEN_REGIONS.summaryName);
      const cleanName = screenAnalyzer.cleanPokemonName(rawName);

      if (!cleanName) {
        throw new Error(`포켓몬 이름을 인식할 수 없습니다. (OCR 결과: "${rawName.trim()}")`);
      }

      const pData = translator.getPokemonByKo(cleanName);
      if (!pData) {
        throw new Error(`도감에서 포켓몬 "${cleanName}"을 찾을 수 없습니다.`);
      }

      // Get stats text box
      const rawStatsText = await screenAnalyzer.ocrRegion(canvas, SCREEN_REGIONS.summaryStatsBox);
      
      // Parse numbers from the stats text
      // Summary stats text usually looks like:
      // HP 143/143
      // 공격 95
      // 방어 80
      // 특공 130
      // 특방 120
      // 스피드 150
      // Let's extract all numbers in order
      const numbers = rawStatsText.match(/\d+/g)?.map(Number) || [];
      if (numbers.length < 6) {
        throw new Error('실수치(HP, 공격, 방어 등) 정보를 충분히 읽지 못했습니다. 수동 입력을 진행해 주세요.');
      }

      // Map parsed numbers to stats
      // Standard SV Summary Screen output has HP, Atk, Def, SpA, SpD, Spe
      // Often HP is written as 143/143, so the first number is current HP, second is Max HP.
      // So if the first two numbers are identical, we offset index.
      let idx = 0;
      let hpVal = 100;
      if (numbers[0] === numbers[1] && numbers.length >= 7) {
        hpVal = numbers[0];
        idx = 2; // skip both HP numbers
      } else {
        hpVal = numbers[0];
        idx = 1;
      }

      const atkVal = numbers[idx] || 100;
      const defVal = numbers[idx+1] || 100;
      const spaVal = numbers[idx+2] || 100;
      const spdVal = numbers[idx+3] || 100;
      const speVal = numbers[idx+4] || 100;

      // Update Form State with OCR values
      setSelectedSpecies(pData);
      setSearchTerm(pData.name_ko);
      setHp(hpVal);
      setAtk(atkVal);
      setDef(defVal);
      setSpa(spaVal);
      setSpd(spdVal);
      setSpe(speVal);

      setOcrLogConsole(`성공적으로 인식했습니다!\n포켓몬: ${pData.name_ko}\n실수치: HP ${hpVal} / A ${atkVal} / B ${defVal} / C ${spaVal} / D ${spdVal} / S ${speVal}`);
    } catch (err: any) {
      console.error(err);
      setOcrError(err.message || '인식 도중 오류가 발생했습니다.');
    } finally {
      setOcrLoading(false);
    }
  };

  const [ocrLogConsole, setOcrLogConsole] = useState('');

  // Save/Add Pokemon to Party
  const handleSavePokemon = () => {
    if (!selectedSpecies) return;

    const actualStats = { hp, atk, def, spa, spd, spe };
    
    // Solve EVs and Nature
    const solved = solveEVsAndNature(selectedSpecies.name_ko, actualStats);
    
    let evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    let ivs = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 };
    let nature = 'Serious';
    let natureKo = '변덕';

    if (solved) {
      evs = solved.evs;
      ivs = solved.ivs;
      nature = solved.nature;
      
      const natFind = solveNatureKoName(solved.nature);
      natureKo = natFind;
    }

    const newPoke: PartyPokemon = {
      id: editingId || Date.now().toString(),
      species: selectedSpecies.name_ko,
      speciesEn: selectedSpecies.name_en,
      level,
      actualStats,
      evs,
      ivs,
      nature,
      natureKo,
      item: item.trim(),
      ability: ability.trim(),
      moves: moves.filter(m => m.trim() !== ''),
    };

    let newParty = [...party];
    if (editingId) {
      newParty = newParty.map(p => p.id === editingId ? newPoke : p);
    } else {
      if (party.length >= 6) {
        alert('파티는 최대 6마리까지 등록할 수 있습니다. 기존 포켓몬을 삭제해 주세요.');
        return;
      }
      newParty.push(newPoke);
    }

    onUpdateParty(newParty);
    resetForm();
  };

  // Helper to translate nature to Korean
  const solveNatureKoName = (natureEn: string): string => {
    const allNatures = [
      ['Hardy', '수줍음'], ['Lonely', '외로움'], ['Brave', '용감'], ['Adamant', '고집'], ['Naughty', '개구쟁이'],
      ['Bold', '대담'], ['Docile', '온순'], ['Relaxed', '무사태평'], ['Impish', '장난꾸러기'], ['Lax', '느긋한'],
      ['Timid', '겁쟁이'], ['Hasty', '성급'], ['Serious', '진지'], ['Jolly', '명랑'], ['Naive', '천진난만'],
      ['Modest', '조심'], ['Mild', '의젓한'], ['Quiet', '냉정'], ['Bashful', '수줍음'], ['Rash', '덜렁이'],
      ['Calm', '차분'], ['Gentle', '얌전'], ['Sassy', '건방'], ['Careful', '신중'], ['Quirky', '변덕']
    ];
    const match = allNatures.find(n => n[0].toLowerCase() === natureEn.toLowerCase());
    return match ? match[1] : '진지';
  };

  // Reset Form state
  const resetForm = () => {
    setEditingId(null);
    setSelectedSpecies(null);
    setSearchTerm('');
    setLevel(50);
    setHp(100);
    setAtk(100);
    setDef(100);
    setSpa(100);
    setSpd(100);
    setSpe(100);
    setItem('');
    setAbility('');
    setMoves(['', '', '', '']);
    setOcrLogConsole('');
    setOcrError('');
  };

  // Edit Pokemon
  const handleEditPokemon = (poke: PartyPokemon) => {
    setEditingId(poke.id);
    const pData = translator.getPokemonByKo(poke.species);
    setSelectedSpecies(pData || null);
    setSearchTerm(poke.species);
    setLevel(poke.level);
    setHp(poke.actualStats.hp);
    setAtk(poke.actualStats.atk);
    setDef(poke.actualStats.def);
    setSpa(poke.actualStats.spa);
    setSpd(poke.actualStats.spd);
    setSpe(poke.actualStats.spe);
    setItem(poke.item);
    setAbility(poke.ability);
    
    const paddedMoves = [...poke.moves];
    while (paddedMoves.length < 4) paddedMoves.push('');
    setMoves(paddedMoves);
  };

  // Delete Pokemon
  const handleDeletePokemon = (id: string) => {
    const newParty = party.filter(p => p.id !== id);
    onUpdateParty(newParty);
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
      {/* 6 Pokemon Slots List */}
      <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>내 엔트리 파티 ({party.length}/6)</h3>
          {party.length < 6 && !editingId && (
            <button onClick={() => setEditingId('new')} style={{ padding: '6px 12px', fontSize: '0.85rem' }}>
              <Plus size={16} /> 추가하기
            </button>
          )}
        </div>

        {party.length === 0 && !editingId && (
          <div style={{ textAlign: 'center', padding: '40px 0', color: 'var(--text-secondary)' }}>
            <Sparkles size={32} style={{ marginBottom: '10px', opacity: 0.3 }} />
            <p>아직 등록된 포켓몬이 없습니다.</p>
            <p style={{ fontSize: '0.8rem', marginTop: '4px' }}>우측의 추가 폼이나 능력치 화면 스크린샷 OCR로 등록하세요.</p>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {party.map((poke) => {
            const types = translator.getPokemonByKo(poke.species)?.types_ko || [];
            
            return (
              <div 
                key={poke.id} 
                className="glass-card" 
                style={{ 
                  padding: '12px 15px', 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  alignItems: 'center',
                  background: 'rgba(255,255,255,0.02)'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 'bold', fontSize: '1.05rem' }}>{poke.species}</span>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Lv.{poke.level}</span>
                    {types.map((t, idx) => (
                      <span 
                        key={idx} 
                        className="type-badge" 
                        style={{ 
                          background: `var(--type-${translator.translateTypeKoToEn(t).toLowerCase()})`,
                          fontSize: '0.65rem',
                          padding: '2px 6px'
                        }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    <span>실수치: {poke.actualStats.hp}-{poke.actualStats.atk}-{poke.actualStats.def}-{poke.actualStats.spa}-{poke.actualStats.spd}-{poke.actualStats.spe}</span>
                    <span style={{ margin: '0 8px' }}>|</span>
                    <span>노력치: H{poke.evs.hp}-A{poke.evs.atk}-B{poke.evs.def}-C{poke.evs.spa}-D{poke.evs.spd}-S{poke.evs.spe}</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    <span>성격: {poke.natureKo} ({poke.nature})</span>
                    <span style={{ margin: '0 8px' }}>|</span>
                    <span>도구: {poke.item || '없음'}</span>
                    <span style={{ margin: '0 8px' }}>|</span>
                    <span>특성: {poke.ability || '없음'}</span>
                  </div>
                  {poke.moves.length > 0 && (
                    <div style={{ display: 'flex', gap: '5px', marginTop: '6px' }}>
                      {poke.moves.map((m, idx) => (
                        <span key={idx} style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.06)', padding: '2px 6px', borderRadius: '4px' }}>
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={() => handleEditPokemon(poke)} className="secondary" style={{ padding: '6px' }}>
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => handleDeletePokemon(poke.id)} className="danger" style={{ padding: '6px' }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit/Add Panel */}
      {editingId ? (
        <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <h4>{editingId === 'new' ? '새 포켓몬 등록' : `${selectedSpecies?.name_ko || '포켓몬'} 정보 수정`}</h4>
          
          {/* OCR Box */}
          <div 
            style={{ 
              border: '2px dashed rgba(255,255,255,0.1)', 
              borderRadius: '8px', 
              padding: '12px', 
              textAlign: 'center',
              position: 'relative'
            }}
          >
            {ocrLoading ? (
              <p style={{ color: 'var(--primary)', fontSize: '0.85rem' }}>능력치 스크린샷 분석 중...</p>
            ) : (
              <div>
                <label style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  <Upload size={16} />
                  능력치 화면 스크린샷으로 자동 채우기 (OCR)
                  <input type="file" accept="image/*" onChange={handleScreenshotUpload} style={{ display: 'none' }} />
                </label>
                {ocrError && <p style={{ color: 'var(--accent-red)', fontSize: '0.75rem', marginTop: '4px' }}>{ocrError}</p>}
                {ocrLogConsole && <pre style={{ color: 'var(--accent-green)', fontSize: '0.75rem', marginTop: '4px', whiteSpace: 'pre-wrap', textAlign: 'left', background: 'rgba(0,0,0,0.2)', padding: '6px', borderRadius: '4px', margin: 0 }}>{ocrLogConsole}</pre>}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            {/* Search Dropdown */}
            <div style={{ flex: 1, position: 'relative' }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>포켓몬 이름</label>
              <input 
                type="text" 
                placeholder="한글 포켓몬명 검색" 
                value={searchTerm} 
                onChange={handleSearchChange}
                style={{ width: '100%' }}
              />
              {filteredPokemon.length > 0 && (
                <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 10, background: '#161d2a', border: '1px solid var(--border-color)', borderRadius: '4px', marginTop: '4px', maxHeight: '160px', overflowY: 'auto' }}>
                  {filteredPokemon.map(p => (
                    <div 
                      key={p.id} 
                      onClick={() => handleSelectPokemon(p)}
                      style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.02)' }}
                    >
                      {p.name_ko} ({p.name_en})
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ width: '80px' }}>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>레벨</label>
              <input 
                type="number" 
                value={level} 
                onChange={(e) => setLevel(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/* Actual Stats Inputs */}
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              능력치 실수치 입력 (성격/노력치가 역산됩니다)
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '8px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', textAlign: 'center', display: 'block' }}>체력(H)</label>
                <input type="number" value={hp} onChange={(e) => setHp(Number(e.target.value))} style={{ width: '100%', textAlign: 'center' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', textAlign: 'center', display: 'block' }}>공격(A)</label>
                <input type="number" value={atk} onChange={(e) => setAtk(Number(e.target.value))} style={{ width: '100%', textAlign: 'center' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', textAlign: 'center', display: 'block' }}>방어(B)</label>
                <input type="number" value={def} onChange={(e) => setDef(Number(e.target.value))} style={{ width: '100%', textAlign: 'center' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', textAlign: 'center', display: 'block' }}>특공(C)</label>
                <input type="number" value={spa} onChange={(e) => setSpa(Number(e.target.value))} style={{ width: '100%', textAlign: 'center' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', textAlign: 'center', display: 'block' }}>특방(D)</label>
                <input type="number" value={spd} onChange={(e) => setSpd(Number(e.target.value))} style={{ width: '100%', textAlign: 'center' }} />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', textAlign: 'center', display: 'block' }}>스피드(S)</label>
                <input type="number" value={spe} onChange={(e) => setSpe(Number(e.target.value))} style={{ width: '100%', textAlign: 'center' }} />
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>지닌물건</label>
              <input 
                type="text" 
                placeholder="구애안경, 생명의구슬 등" 
                value={item} 
                onChange={(e) => setItem(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>특성</label>
              <input 
                type="text" 
                placeholder="옹골참, 부유 등" 
                value={ability} 
                onChange={(e) => setAbility(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>
          </div>

          {/* Moves Inputs */}
          <div>
            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>보유 기술 (최대 4개)</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {moves.map((moveVal, idx) => (
                <input 
                  key={idx}
                  type="text" 
                  placeholder={`기술 ${idx+1}`} 
                  value={moveVal} 
                  onChange={(e) => {
                    const newMoves = [...moves];
                    newMoves[idx] = e.target.value;
                    setMoves(newMoves);
                  }}
                  style={{ width: '100%' }}
                />
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
            <button onClick={handleSavePokemon} style={{ flex: 1 }}>
              <Check size={16} /> 저장하기
            </button>
            <button onClick={resetForm} className="secondary" style={{ flex: 1 }}>
              취소
            </button>
          </div>
        </div>
      ) : (
        <div className="glass-card" style={{ padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: 'var(--text-secondary)' }}>
          <Info size={32} style={{ marginBottom: '10px', opacity: 0.3 }} />
          <p>등록된 포켓몬을 수정하거나 새로운 포켓몬을 추가하려면</p>
          <p style={{ fontSize: '0.85rem', marginTop: '4px' }}>[추가하기] 버튼을 누르거나 목록에서 포켓몬을 클릭하세요.</p>
        </div>
      )}
    </div>
  );
};
export default MyParty;
