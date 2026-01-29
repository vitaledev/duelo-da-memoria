import React from 'react';
import { GameState } from '../types';

interface HUDProps {
  gameState: GameState;
  onMenu: () => void;
  t: any;
}

export const HUD: React.FC<HUDProps> = ({ gameState, onMenu, t }) => {
  const myStreak = gameState.lastWinner === 'me';
  const oppStreak = gameState.lastWinner === 'opponent';

  return (
    <div className="absolute top-[40%] left-0 -translate-y-1/2 w-full h-14 z-50 flex items-center justify-between px-2 sm:px-4 bg-black/90 border-y-4 border-black shadow-[0_0_10px_rgba(0,0,0,0.5)] text-white font-bold pointer-events-none">
       {/* Opponent Side */}
       <div className="flex items-center gap-2 w-1/3 overflow-hidden">
          <div className="flex flex-col items-start">
             <div className="flex items-center gap-1 w-full min-w-0 mb-1">
                <span className="text-[10px] sm:text-xs text-red-400 uppercase tracking-widest truncate flex-1 text-left">{gameState.opponentName || t.rival}</span>
                {gameState.opponentTrophies > 0 && (
                    <span className="text-[10px] sm:text-xs text-yellow-300 tracking-widest flex-shrink-0">T{gameState.opponentTrophies}</span>
                )}
             </div>
             <div className="flex items-center gap-1">
                 {Array.from({length: 3}).map((_, i) => (
                    <div key={i} className={`w-3 h-3 border border-white ${i < gameState.opponentRoundWins ? 'bg-red-500' : 'bg-gray-800'}`} />
                 ))}
                 {oppStreak && <span className="text-sm animate-pulse ml-1">🔥</span>}
             </div>
          </div>
       </div>

       {/* Center - Empty/Logo for clean look */}
       <div className="flex justify-center w-1/3">
           {/* No button here as requested */}
       </div>

       {/* My Side */}
       <div className="flex items-center gap-2 justify-end w-1/3 overflow-hidden">
          <div className="flex flex-col items-end">
             <div className="flex items-center gap-1 w-full min-w-0 justify-end mb-1">
                {gameState.myTrophies > 0 && (
                    <span className="text-[10px] sm:text-xs text-yellow-300 tracking-widest flex-shrink-0">T{gameState.myTrophies}</span>
                )}
                <span className="text-[10px] sm:text-xs text-green-400 uppercase tracking-widest truncate flex-1 text-right">{gameState.playerName || t.you}</span>
             </div>
             <div className="flex items-center gap-1">
                 {myStreak && <span className="text-sm animate-pulse mr-1">🔥</span>}
                 {Array.from({length: 3}).map((_, i) => (
                    <div key={i} className={`w-3 h-3 border border-white ${i < gameState.myRoundWins ? 'bg-green-500' : 'bg-gray-800'}`} />
                 ))}
             </div>
          </div>
       </div>
    </div>
  );
};
