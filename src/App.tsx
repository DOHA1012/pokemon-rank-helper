import { useState, useEffect } from 'react';
import ScreenStream from './components/ScreenStream';
import MyParty from './components/MyParty';
import type { PartyPokemon } from './components/MyParty';
import BattleDashboard from './components/BattleDashboard';
import { LayoutDashboard, Users, Swords } from 'lucide-react';
import './App.css';

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'party'>('dashboard');
  const [party, setParty] = useState<PartyPokemon[]>([]);
  
  // OCR stream states
  const [myHpPercent, setMyHpPercent] = useState(100);
  const [oppHpPercent, setOppHpPercent] = useState(100);
  const [detectedOpponentName, setDetectedOpponentName] = useState('');
  const [detectedMove, setDetectedMove] = useState('');

  // Load party from localStorage on startup
  useEffect(() => {
    const saved = localStorage.getItem('pokemon_rank_party');
    if (saved) {
      try {
        setParty(JSON.parse(saved));
      } catch (err) {
        console.error('Failed to parse saved party:', err);
      }
    }
  }, []);

  // Save party to localStorage when it changes
  const handleUpdateParty = (newParty: PartyPokemon[]) => {
    setParty(newParty);
    localStorage.setItem('pokemon_rank_party', JSON.stringify(newParty));
  };

  const handleHpUpdate = (myHp: number, oppHp: number) => {
    setMyHpPercent(myHp);
    setOppHpPercent(oppHp);
  };

  const handleOpponentNameDetected = (name: string) => {
    setDetectedOpponentName(name);
    // Reset move when opponent changes
    setDetectedMove('');
  };

  const handleMoveDetected = (moveName: string) => {
    setDetectedMove(moveName);
  };

  return (
    <div id="root">
      {/* Top Header */}
      <header 
        style={{ 
          background: 'rgba(15, 23, 42, 0.6)', 
          backdropFilter: 'blur(10px)',
          borderBottom: '1px solid var(--border-color)',
          padding: '15px 30px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 100
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div 
            style={{ 
              background: 'var(--primary)', 
              borderRadius: '8px', 
              padding: '6px', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center',
              boxShadow: '0 0 15px var(--primary-glow)'
            }}
          >
            <Swords size={22} color="#fff" />
          </div>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, letterSpacing: '-0.5px' }}>
              포켓몬 랭크배틀 도우미
            </h2>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
              실시간 화면 공유 및 픽셀 OCR 자동 분석 대시보드
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button 
            className={activeTab === 'dashboard' ? '' : 'secondary'} 
            onClick={() => setActiveTab('dashboard')}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
          >
            <LayoutDashboard size={16} />
            실시간 배틀 도우미
          </button>
          <button 
            className={activeTab === 'party' ? '' : 'secondary'} 
            onClick={() => setActiveTab('party')}
            style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem' }}
          >
            <Users size={16} />
            내 파티 관리 ({party.length}/6)
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="container" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        
        {activeTab === 'dashboard' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* Warning if no party is registered */}
            {party.length === 0 && (
              <div 
                className="glass-card" 
                style={{ 
                  padding: '15px 20px', 
                  borderLeft: '4px solid var(--accent-yellow)', 
                  background: 'rgba(245, 158, 11, 0.06)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  <span style={{ fontWeight: 'bold', fontSize: '0.9rem', color: 'var(--accent-yellow)', display: 'block' }}>
                    등록된 파티 포켓몬이 없습니다!
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    실시간 데미지 계산 및 스피드 비교를 위해 먼저 [내 파티 관리] 탭에서 포켓몬을 등록해 주세요.
                  </span>
                </div>
                <button 
                  onClick={() => setActiveTab('party')} 
                  style={{ background: 'var(--accent-yellow)', color: '#000', fontSize: '0.8rem', padding: '6px 12px' }}
                >
                  파티 등록하러 가기
                </button>
              </div>
            )}

            {/* Battle Layout: Stream panel + Dashboard Panel */}
            <div style={{ display: 'grid', gridTemplateColumns: '4.5fr 7.5fr', gap: '20px', alignItems: 'start' }}>
              
              {/* Left Side: Live Screen share camera & OCR log */}
              <div style={{ position: 'sticky', top: '85px' }}>
                <ScreenStream 
                  onHpUpdate={handleHpUpdate}
                  onOpponentNameDetected={handleOpponentNameDetected}
                  onMoveDetected={handleMoveDetected}
                />
              </div>

              {/* Right Side: Damage Calc, Speed lines, PP Tracker */}
              <div>
                <BattleDashboard 
                  party={party}
                  detectedOpponentName={detectedOpponentName}
                  detectedMove={detectedMove}
                  myHpPercent={myHpPercent}
                  oppHpPercent={oppHpPercent}
                />
              </div>

            </div>

          </div>
        ) : (
          <div>
            <MyParty 
              party={party}
              onUpdateParty={handleUpdateParty}
            />
          </div>
        )}

      </main>

      {/* Footer */}
      <footer 
        style={{ 
          padding: '20px', 
          textAlign: 'center', 
          borderTop: '1px solid var(--border-color)', 
          color: 'var(--text-muted)',
          fontSize: '0.8rem',
          background: 'rgba(9, 11, 16, 0.8)'
        }}
      >
        <span>© 2026 포켓몬 랭크배틀 도우미 (OCR Tactical Assistant) · </span>
        <span style={{ color: 'var(--primary)' }}>Powered by Smogon Calc & Tesseract.js</span>
      </footer>
    </div>
  );
}

export default App;
