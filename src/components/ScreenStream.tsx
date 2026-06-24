import React, { useRef, useEffect, useState } from 'react';
import { screenAnalyzer, SCREEN_REGIONS } from '../services/screenAnalyzer';
import type { RegionRect } from '../services/screenAnalyzer';
import { Play, Square, Video, RefreshCw } from 'lucide-react';

interface ScreenStreamProps {
  onHpUpdate: (myHpPercent: number, oppHpPercent: number) => void;
  onOpponentNameDetected: (name: string) => void;
  onMoveDetected: (moveName: string) => void;
}

export const ScreenStream: React.FC<ScreenStreamProps> = ({
  onHpUpdate,
  onOpponentNameDetected,
  onMoveDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [lastScanTime, setLastScanTime] = useState<string>('대기 중');
  const [ocrLog, setOcrLog] = useState<string>('화면 공유를 시작해 주세요.');
  const [ocrStatus, setOcrStatus] = useState<'idle' | 'loading' | 'success'>('idle');

  // HP values in UI
  const [myHpPercent, setMyHpPercent] = useState<number>(100);
  const [oppHpPercent, setOppHpPercent] = useState<number>(100);

  // Start Screen Capture
  const startCapture = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });
      
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setIsScanning(true);
      setOcrLog('화면 공유 연동 완료. 자동 분석을 시작합니다.');
    } catch (err) {
      console.error('Screen capture failed:', err);
      setOcrLog('화면 공유에 실패했습니다: ' + err);
    }
  };

  // Stop Screen Capture
  const stopCapture = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setIsScanning(false);
    setOcrLog('화면 공유 중지됨.');
    setOcrStatus('idle');
  };

  useEffect(() => {
    return () => {
      // Clean up stream on unmount
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  // Main Loop for HP Bar Detection & Smart OCR
  useEffect(() => {
    if (!isScanning || !stream) return;

    let animFrameId: number;
    let lastOcrTime = 0;
    let prevOpponentNameAreaHash = '';

    // Helper to hash image data to detect changes
    const getImageHash = (ctx: CanvasRenderingContext2D, region: RegionRect, canvasWidth: number, canvasHeight: number) => {
      const x = canvasWidth * region.x;
      const y = canvasHeight * region.y;
      const w = canvasWidth * region.width;
      const h = canvasHeight * region.height;
      const imgData = ctx.getImageData(x, y, w, h);
      const data = imgData.data;
      
      // Compute simple hash by sampling pixels
      let sum = 0;
      for (let i = 0; i < data.length; i += 40) {
        sum += data[i] + data[i+1] + data[i+2];
      }
      return sum.toString();
    };

    const processFrame = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.paused || video.ended) {
        animFrameId = requestAnimationFrame(processFrame);
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animFrameId = requestAnimationFrame(processFrame);
        return;
      }

      // Sync canvas resolution with video stream
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      // Draw current video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // 1. HP Bar Scanning (Runs every frame / fast pixel scanning)
      try {
        const myHp = screenAnalyzer.analyzeHpBar(canvas, false);
        const oppHp = screenAnalyzer.analyzeHpBar(canvas, true);

        setMyHpPercent(myHp);
        setOppHpPercent(oppHp);
        onHpUpdate(myHp, oppHp);
      } catch (err) {
        console.error('HP bar analysis error:', err);
      }

      // 2. Smart OCR triggers
      const now = Date.now();
      
      // Throttle OCR requests (at least 3 seconds between OCR scans) to prevent freezing
      if (now - lastOcrTime > 3000) {
        // We detect changes in the Opponent Name region.
        // If the pixel hash of the opponent name region changes significantly, it means a new Pokemon has appeared!
        const currentHash = getImageHash(ctx, SCREEN_REGIONS.opponentName, canvas.width, canvas.height);
        
        // If hash difference is large, trigger name OCR
        if (prevOpponentNameAreaHash && Math.abs(Number(currentHash) - Number(prevOpponentNameAreaHash)) > 5000) {
          console.log('Opponent name region change detected! Running OCR...');
          triggerOcrScan(canvas);
          lastOcrTime = now;
        }
        prevOpponentNameAreaHash = currentHash;

        // Also check if battle message area changed, indicating a move usage
        // For simplicity, we can do a background scan of battle message box if active
        // Let's implement it inside manual scan or auto scan toggle
      }

      // Render overlay boxes on the preview canvas
      drawOverlays(ctx, canvas.width, canvas.height);

      animFrameId = requestAnimationFrame(processFrame);
    };

    // Draw scanning boundaries on the canvas
    const drawOverlays = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      // Draw HP region borders
      const drawBox = (region: RegionRect, label: string, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        const rx = w * region.x;
        const ry = h * region.y;
        const rw = w * region.width;
        const rh = h * region.height;
        ctx.strokeRect(rx, ry, rw, rh);

        ctx.fillStyle = color;
        ctx.font = '12px sans-serif';
        ctx.fillText(label, rx, ry - 4);
      };

      drawBox(SCREEN_REGIONS.opponentName, '상대 포켓몬 이름 감지 영역', '#e74c3c');
      drawBox(SCREEN_REGIONS.opponentHpBar, '상대 HP 바 분석 영역', '#f1c40f');
      drawBox(SCREEN_REGIONS.myName, '내 포켓몬 이름 감지 영역', '#3498db');
      drawBox(SCREEN_REGIONS.myHpBar, '내 HP 바 분석 영역', '#2ecc71');
      drawBox(SCREEN_REGIONS.battleMessage, '기술 사용 메시지 감지 영역', '#9b59b6');
    };

    animFrameId = requestAnimationFrame(processFrame);

    return () => {
      cancelAnimationFrame(animFrameId);
    };
  }, [isScanning, stream]);

  // Execute manual OCR Scan
  const handleManualScan = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setOcrStatus('loading');
    setOcrLog('수동 화면 스캔 중...');
    await triggerOcrScan(canvas);
  };

  const triggerOcrScan = async (canvas: HTMLCanvasElement) => {
    try {
      setOcrStatus('loading');
      
      // 1. Scan Opponent Name
      const oppRawName = await screenAnalyzer.ocrRegion(canvas, SCREEN_REGIONS.opponentName);
      const cleanOppName = screenAnalyzer.cleanPokemonName(oppRawName);
      
      // 2. Scan Battle Message
      const rawMessage = await screenAnalyzer.ocrRegion(canvas, SCREEN_REGIONS.battleMessage);
      const detectedMove = screenAnalyzer.detectMoveFromMessage(rawMessage);

      // Clean raw name representation
      let logMsg = '';
      if (cleanOppName) {
        onOpponentNameDetected(cleanOppName);
        logMsg += `상대 포켓몬 감지: ${cleanOppName} (${oppRawName.trim()})\n`;
      } else {
        logMsg += `상대 포켓몬 인식 실패 (OCR 결과: "${oppRawName.trim()}")\n`;
      }

      if (rawMessage.trim()) {
        logMsg += `로그 메시지: "${rawMessage.trim()}"\n`;
        if (detectedMove) {
          onMoveDetected(detectedMove);
          logMsg += `-> 감지된 기술: ${detectedMove}\n`;
        }
      }

      setOcrLog(logMsg || '감지된 정보 없음');
      setOcrStatus('success');
      setLastScanTime(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Manual OCR Scan failed:', err);
      setOcrLog('OCR 스캔 오류 발생.');
      setOcrStatus('idle');
    }
  };

  return (
    <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Video size={20} color="#6366f1" />
          실시간 화면 공유 및 감지 (Auto Stream)
        </h3>
        
        <div style={{ display: 'flex', gap: '10px' }}>
          {!stream ? (
            <button onClick={startCapture} style={{ background: 'var(--primary)' }}>
              <Play size={16} /> 화면 공유 시작
            </button>
          ) : (
            <button onClick={stopCapture} className="danger">
              <Square size={16} /> 화면 공유 중지
            </button>
          )}
          
          <button 
            onClick={handleManualScan} 
            className="secondary" 
            disabled={!stream || ocrStatus === 'loading'}
          >
            <RefreshCw size={16} className={ocrStatus === 'loading' ? 'spin-anim' : ''} />
            수동 스캔
          </button>
        </div>
      </div>

      <div 
        style={{ 
          position: 'relative', 
          width: '100%', 
          aspectRatio: '16/9', 
          background: '#090d16',
          borderRadius: '12px',
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.05)'
        }}
      >
        {/* Hidden video element that receives screen share */}
        <video 
          ref={videoRef} 
          autoPlay 
          playsInline 
          muted 
          style={{ display: 'none' }} 
        />
        
        {/* Visible Canvas showing overlays */}
        <canvas 
          ref={canvasRef} 
          style={{ 
            width: '100%', 
            height: '100%', 
            objectFit: 'contain',
            opacity: stream ? 1 : 0.2
          }} 
        />

        {!stream && (
          <div 
            style={{ 
              position: 'absolute', 
              top: '50%', 
              left: '50%', 
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              color: 'var(--text-secondary)'
            }}
          >
            <Video size={48} style={{ marginBottom: '10px', opacity: 0.3 }} />
            <p>Nintendo Switch 화면 (에뮬레이터, OBS, 캡처 카드 창)을 공유하면</p>
            <p style={{ fontSize: '0.85rem', marginTop: '4px' }}>HP바와 포켓몬 이름이 실시간으로 자동 분석됩니다.</p>
          </div>
        )}
      </div>

      {stream && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
          {/* Live HP Indicator */}
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '12px', background: 'rgba(0,0,0,0.2)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>실시간 픽셀 감지 HP</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span>상대방 HP:</span>
                <span style={{ fontWeight: 'bold', color: 'var(--accent-red)' }}>{oppHpPercent}%</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span>내 포켓몬 HP:</span>
                <span style={{ fontWeight: 'bold', color: 'var(--accent-green)' }}>{myHpPercent}%</span>
              </div>
            </div>
          </div>

          {/* OCR Console */}
          <div className="glass-card" style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '12px', background: 'rgba(0,0,0,0.2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              <span>인식 로그 콘솔</span>
              <span>최근 인식: {lastScanTime}</span>
            </div>
            <pre 
              style={{ 
                margin: 0, 
                fontSize: '0.75rem', 
                color: 'var(--accent-green)',
                whiteSpace: 'pre-wrap', 
                maxHeight: '60px', 
                overflowY: 'auto',
                fontFamily: 'monospace'
              }}
            >
              {ocrLog}
            </pre>
          </div>
        </div>
      )}

      <style>{`
        .spin-anim {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
export default ScreenStream;
