// Initial declaration for the global Peer object loaded via CDN
declare global {
  interface Window {
    Peer: any;
    confetti: any;
  }
}

export interface Card {
  id: number;
  emoji: string;
  isFlipped: boolean;
  isMatched: boolean;
  pairKey?: string;
  pairType?: 'operation' | 'result';
}

export type GameMode = 'name_select' | 'menu' | 'rule_select' | 'multiplayer_select' | 'join_code' | 'multiplayer' | 'bot' | 'solo';
export type GameTheme = 'classic' | 'halloween';
export type GameRule = 'classic' | 'battle' | 'battle_royale' | 'math';

export interface GameState {
  mode: GameMode;
  status: 'lobby' | 'connecting' | 'playing' | 'waiting_opponent' | 'ended';
  isHost: boolean;
  roomId: string | null;
  
  // Identities
  playerName: string;
  opponentName: string;

  // Scoring / Progress
  myScore: number;
  opponentScore: number;
  combo: number; // Current combo streak
  ruleSet: GameRule;
  theme: GameTheme;
  gridSize: 4 | 5 | 6;
  mana: number;
  myRoundWins: number;
  opponentRoundWins: number;
  
  // Timing for "Wait for Both" logic
  myEndTime: number | null; // ms elapsed
  opponentEndTime: number | null; // ms elapsed

  winner: 'me' | 'opponent' | 'draw' | null;
  elapsedTime: number; // Current timer value in seconds
  
  // Progression Stats
  myTrophies: number; // Series trophies
  opponentTrophies: number; // Series trophies
  lastWinner: 'me' | 'opponent' | null; 
  matchWinner: 'me' | 'opponent' | null; // Winner of the 3-round series

  // Rematch State
  rematchRequestedByMe: boolean;
  rematchRequestedByOpponent: boolean;
}

export type SwapIndices = [number, number];

export type PeerData = 
  | { type: 'NAME_UPDATE'; name: string }
  | { type: 'SYNC_BOARD'; board: Card[]; opponentBoard?: Card[]; resetSeries?: boolean; ruleSet?: GameRule; theme?: GameTheme; gridSize?: 4 | 5 | 6 }
  | { type: 'OPPONENT_MATCH'; cardIds: number[]; combo: number }
  | { type: 'PLAYER_FINISHED'; time: number } // New: Sent when a player finishes
  | { type: 'POWER_UP'; kind: 'fog' | 'quake' | 'xray'; indices?: SwapIndices | SwapIndices[]; revealIds?: number[] }
  | { type: 'GAME_OVER'; winner: 'host' | 'client' }
  | { type: 'REMATCH_REQ' } 
  | { type: 'RESTART'; board: Card[]; opponentBoard?: Card[]; resetSeries?: boolean; ruleSet?: GameRule; theme?: GameTheme; gridSize?: 4 | 5 | 6 }; 

export interface GameConfig {
  gridSize: number; 
}
