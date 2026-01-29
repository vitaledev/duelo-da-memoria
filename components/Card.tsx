import React from 'react';
import { Card as CardType } from '../types';

interface CardProps {
  card: CardType;
  onClick?: (id: number) => void;
  disabled: boolean;
  isSmall?: boolean; // For opponent view
  preview?: boolean; // X-ray preview
  gridSize?: 4 | 5 | 6;
  pulse?: boolean;
}

export const Card: React.FC<CardProps> = ({ card, onClick, disabled, isSmall = false, preview = false, gridSize = 4, pulse = false }) => {
  const handleClick = () => {
    if (!disabled && !card.isFlipped && !card.isMatched && onClick) {
      onClick(card.id);
    }
  };

  const isFaceUp = card.isFlipped || card.isMatched || preview;
  const isPreviewing = preview;
  const isPreviewOnly = preview && !card.isMatched && !card.isFlipped;
  const isImageCard = card.emoji.startsWith('http');
  const isMathCard = !!card.pairKey;
  const isMathOperation = card.pairType === 'operation';
  const mathLabel = isMathCard ? card.emoji.replace(' x ', ' × ') : card.emoji;

  // UPDATED: isSmall is now much larger for the 50/50 split view
  const sizeClasses = isSmall 
    ? gridSize === 6
        ? 'h-10 w-8 sm:h-14 sm:w-10 text-sm sm:text-base'
        : gridSize === 5
            ? 'h-12 w-9 sm:h-16 sm:w-12 text-base sm:text-lg'
            : 'h-16 w-12 sm:h-20 sm:w-16 text-lg sm:text-xl'
    : gridSize === 6
        ? 'h-14 w-10 sm:h-16 sm:w-12 text-lg sm:text-xl'
        : gridSize === 5
        ? 'h-16 w-12 sm:h-20 sm:w-16 text-xl sm:text-2xl'
        : 'h-20 w-16 sm:h-24 sm:w-20 text-2xl sm:text-3xl';

  const mathTextSize = (() => {
    if (isSmall) {
      if (gridSize === 6) return isMathOperation ? 'text-[9px]' : 'text-[10px]';
      if (gridSize === 5) return isMathOperation ? 'text-[10px]' : 'text-xs';
      return isMathOperation ? 'text-xs' : 'text-sm';
    }
    if (gridSize === 6) return isMathOperation ? 'text-xs' : 'text-base';
    if (gridSize === 5) return isMathOperation ? 'text-sm' : 'text-lg';
    return isMathOperation ? 'text-base' : 'text-2xl';
  })();

  return (
    <div
      className={`relative ${sizeClasses} perspective-1000 cursor-pointer select-none transition-all duration-300 card-tilt active:scale-95 ${pulse ? 'card-pop' : ''}`}
      onClick={handleClick}
    >
      <div
        className={`w-full h-full transition-transform duration-300 transform-style-3d card-3d ${
          isFaceUp ? 'rotate-y-180' : ''
        }`}
      >
        {/* Card Back (Question Block) */}
        <div className="absolute w-full h-full bg-[#e89d1e] border-4 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] flex items-center justify-center backface-hidden z-10 hover:bg-[#ffb638] transition-colors group box-border card-depth card-back">
            {/* Bolts */}
            <div className="absolute top-0.5 left-0.5 w-1 h-1 bg-[#8f5507]"></div>
            <div className="absolute top-0.5 right-0.5 w-1 h-1 bg-[#8f5507]"></div>
            <div className="absolute bottom-0.5 left-0.5 w-1 h-1 bg-[#8f5507]"></div>
            <div className="absolute bottom-0.5 right-0.5 w-1 h-1 bg-[#8f5507]"></div>
            
            <span className="text-[#642b09] font-black opacity-80 shadow-sm">?</span>
        </div>

        {/* Card Front (Revealed state) */}
        <div
          className={`absolute w-full h-full border-4 flex items-center justify-center backface-hidden card-front box-border card-depth ${
            card.isMatched 
              ? 'bg-yellow-200 border-[#e89d1e] shadow-[0_0_0_2px_#fff]' 
              : 'bg-white border-black'
          } ${isPreviewing ? 'opacity-75' : ''}`}
        >
          {isImageCard ? (
            <img
              src={card.emoji}
              alt=""
              className={`w-3/4 h-3/4 object-contain card-icon ${isPreviewOnly ? 'opacity-80' : ''}`}
            />
          ) : isMathCard ? (
            <span
              className={`px-1 text-center font-mono font-black leading-tight ${mathTextSize} ${
                isMathOperation ? 'tracking-tight text-slate-700' : 'tracking-wide text-black'
              } ${isPreviewOnly ? 'opacity-80' : ''}`}
            >
              {mathLabel}
            </span>
          ) : (
            <span className={`card-icon ${isPreviewOnly ? 'opacity-80' : ''} select-none`}>{card.emoji}</span>
          )}
        </div>
      </div>
      {pulse && <span className="absolute inset-0 pointer-events-none card-burst" aria-hidden="true" />}
    </div>
  );
};
