import { createWorker } from 'tesseract.js';
import { translator } from './translator';

// Normalized coordinates for Switch 16:9 screen elements
// Values represent percentages of width (x) and height (y)
export interface RegionRect {
  x: number;      // left percentage (0 to 1)
  y: number;      // top percentage (0 to 1)
  width: number;  // width percentage (0 to 1)
  height: number; // height percentage (0 to 1)
}

export const SCREEN_REGIONS = {
  // Opponent active Pokemon info (Top-Right)
  opponentName: { x: 0.60, y: 0.11, width: 0.28, height: 0.08 } as RegionRect,
  opponentHpBar: { x: 0.64, y: 0.198, width: 0.198, height: 0.024 } as RegionRect,

  // My active Pokemon info (Bottom-Left)
  myName: { x: 0.15, y: 0.65, width: 0.28, height: 0.08 } as RegionRect,
  myHpBar: { x: 0.177, y: 0.748, width: 0.188, height: 0.024 } as RegionRect,

  // Battle text log banner (Bottom Center)
  battleMessage: { x: 0.15, y: 0.81, width: 0.70, height: 0.14 } as RegionRect,
  
  // My Pokemon summary screen stats box (For register OCR)
  summaryStatsBox: { x: 0.50, y: 0.22, width: 0.45, height: 0.55 } as RegionRect,
  summaryName: { x: 0.50, y: 0.08, width: 0.40, height: 0.10 } as RegionRect,
};

export interface AnalyzedFrame {
  opponentName: string;
  opponentHpPercent: number; // 0 to 100
  myName: string;
  myHpPercent: number; // 0 to 100
  battleMessage: string;
}

// Check if pixel color is HP bar active (Green, Yellow, Red)
// SV HP bar colors:
// - Green: R ~ 40-70, G ~ 200-255, B ~ 80-120
// - Yellow: R ~ 240-255, G ~ 180-220, B ~ 40-70
// - Red: R ~ 230-255, G ~ 60-90, B ~ 60-90
// - Empty/Background: dark grey/black (R, G, B all < 80)
const isHpColorActive = (r: number, g: number, b: number): boolean => {
  // Green active
  if (g > 150 && r < 130 && b < 150) return true;
  // Yellow active
  if (r > 180 && g > 130 && b < 100) return true;
  // Red active
  if (r > 150 && g < 100 && b < 100) return true;
  
  return false;
};

// Check if pixel is empty HP bar background
const isHpColorEmpty = (r: number, g: number, b: number): boolean => {
  // Dark grey/black empty bar background in SV
  return r < 100 && g < 100 && b < 100;
};

class ScreenAnalyzerService {
  private ocrWorker: any = null;

  async initWorker() {
    if (this.ocrWorker) return;
    
    // Create Tesseract worker for Korean and English text recognition
    const worker = await createWorker('kor+eng');
    this.ocrWorker = worker;
    console.log('Tesseract OCR Worker initialized successfully.');
  }

  async terminateWorker() {
    if (this.ocrWorker) {
      await this.ocrWorker.terminate();
      this.ocrWorker = null;
    }
  }

  // Get cropped canvas helper
  getCroppedCanvas(
    sourceCanvas: HTMLCanvasElement,
    region: RegionRect
  ): HTMLCanvasElement {
    const cropCanvas = document.createElement('canvas');
    const ctx = cropCanvas.getContext('2d');
    
    const x = sourceCanvas.width * region.x;
    const y = sourceCanvas.height * region.y;
    const w = sourceCanvas.width * region.width;
    const h = sourceCanvas.height * region.height;

    cropCanvas.width = w;
    cropCanvas.height = h;

    if (ctx) {
      ctx.drawImage(sourceCanvas, x, y, w, h, 0, 0, w, h);
    }
    return cropCanvas;
  }

  // Analyze HP bar percentage using pixel scanning
  analyzeHpBar(sourceCanvas: HTMLCanvasElement, isOpponent: boolean): number {
    const region = isOpponent ? SCREEN_REGIONS.opponentHpBar : SCREEN_REGIONS.myHpBar;
    const cropped = this.getCroppedCanvas(sourceCanvas, region);
    const ctx = cropped.getContext('2d');
    if (!ctx) return 100;

    const imgData = ctx.getImageData(0, 0, cropped.width, cropped.height);
    const pixels = imgData.data;

    // We scan a horizontal line in the middle of the cropped HP bar height
    const midY = Math.floor(cropped.height / 2);
    let activeCount = 0;
    let emptyCount = 0;

    // Scan across the width
    for (let x = 0; x < cropped.width; x++) {
      const idx = (midY * cropped.width + x) * 4;
      const r = pixels[idx];
      const g = pixels[idx + 1];
      const b = pixels[idx + 2];

      if (isHpColorActive(r, g, b)) {
        activeCount++;
      } else if (isHpColorEmpty(r, g, b)) {
        emptyCount++;
      }
    }

    const total = activeCount + emptyCount;
    if (total === 0) return 100; // If color not found, default to 100

    return parseFloat(((activeCount / total) * 100).toFixed(1));
  }

  // Run OCR on a specific region
  async ocrRegion(sourceCanvas: HTMLCanvasElement, region: RegionRect): Promise<string> {
    if (!this.ocrWorker) {
      await this.initWorker();
    }

    const cropped = this.getCroppedCanvas(sourceCanvas, region);
    
    // OCR requires a high contrast image, so we apply simple binarization/grayscale on canvas if needed
    // (Tesseract.js does this automatically, but sending a clean image helps)
    const dataUrl = cropped.toDataURL('image/png');
    
    try {
      const { data: { text } } = await this.ocrWorker.recognize(dataUrl);
      return text.trim();
    } catch (err) {
      console.error('OCR recognition error:', err);
      return '';
    }
  }

  // Clean OCR pokemon name (removes noise, matches closest Korean name)
  cleanPokemonName(rawName: string): string {
    // Remove special characters, spaces
    const clean = rawName.replace(/[^가-힣a-zA-Z0-9]/g, '');
    if (!clean) return '';

    // Search closest Korean name in translator
    const list = translator.getAllPokemonList();
    
    // Check direct matching first
    const matched = translator.getPokemonByKo(clean);
    if (matched) return matched.name_ko;

    // Fallback: simple fuzzy matching (contains or length-based)
    for (const p of list) {
      // If our cleaned string contains the Pokemon name, or vice versa
      if (clean.includes(p.name_ko) || p.name_ko.includes(clean)) {
        if (Math.abs(clean.length - p.name_ko.length) <= 2) {
          return p.name_ko;
        }
      }
    }

    return clean;
  }

  // Parse moves from battle message
  // Example SV banner: "상대방의 날개치는머리의 문포스!" or "날개치는머리는 문포스을(를) 사용했다!"
  // Let's scan the message for known moves in our translation DB
  detectMoveFromMessage(message: string): string | null {
    if (!message) return null;
    
    // Clean string for matching
    const cleanedMessage = message.replace(/\s+/g, '');
    
    const moves = translator.getAllMovesList();
    
    // Try to find a move name inside the message
    // Sort moves by length descending to match longer move names first (e.g., "하이드로펌프" before "펌프")
    const sortedMoves = [...moves].sort((a, b) => b.name_ko.length - a.name_ko.length);

    for (const m of sortedMoves) {
      if (m.name_ko.length >= 2 && cleanedMessage.includes(m.name_ko)) {
        return m.name_ko;
      }
    }

    return null;
  }
}

export const screenAnalyzer = new ScreenAnalyzerService();
export default screenAnalyzer;
