import React from 'react';

interface ProgressBarProps {
  myScore: number;
  opponentScore: number;
  totalPairs: number;
  isSolo: boolean;
  myFinished: boolean;
  oppFinished: boolean;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({ myScore, opponentScore, totalPairs, isSolo, myFinished, oppFinished }) => {
  const myProgress = (myScore / totalPairs) * 100;
  const oppProgress = (opponentScore / totalPairs) * 100;

  if (isSolo) {
    return (
        <div className="w-full max-w-md mx-auto px-4 py-2 bg-black border-y-4 border-white relative z-20">
          <div className="flex justify-between text-[10px] text-white mb-1">
            <span className="text-yellow-400">WORLD 1-1</span>
            <span className="text-white">TIME</span>
          </div>
          <div className="w-full h-6 bg-gray-700 border-2 border-white relative">
             <div className="h-full bg-green-500 transition-all duration-300 border-r-2 border-white" style={{ width: `${myProgress}%` }}></div>
          </div>
        </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto px-4 py-2 bg-black border-y-4 border-white relative z-20">
      <div className="flex justify-between text-[10px] mb-1">
        <span className={oppFinished ? "text-red-400 animate-blink" : "text-red-400"}>
            {oppFinished ? "GAME OVER" : `P2 SCORE: ${opponentScore}`}
        </span>
        <span className={myFinished ? "text-green-400 animate-blink" : "text-green-400"}>
             {myFinished ? "COURSE CLEAR" : `P1 SCORE: ${myScore}`}
        </span>
      </div>
      
      {/* Split Bar */}
      <div className="flex gap-2 mt-1">
         {/* P2 Bar */}
         <div className="flex-1 h-6 bg-gray-800 border-2 border-white relative">
             <div className={`h-full border-r-2 border-white transition-all duration-300 ${oppFinished ? 'bg-red-400' : 'bg-red-600'}`} style={{ width: `${oppProgress}%` }}></div>
             {/* Grid lines for retro feel */}
             <div className="absolute inset-0 bg-[url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAIklEQVQIW2NkQAKrVq36zwjjgzjwqgABJBNIPsgmCAgwBAD+wgS3W61P/wAAAABJRU5ErkJggg==')] opacity-20"></div>
         </div>
         
         {/* P1 Bar */}
         <div className="flex-1 h-6 bg-gray-800 border-2 border-white relative flex justify-end">
             <div className={`h-full border-l-2 border-white transition-all duration-300 ${myFinished ? 'bg-green-400' : 'bg-green-600'}`} style={{ width: `${myProgress}%` }}></div>
             <div className="absolute inset-0 bg-[url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAAIklEQVQIW2NkQAKrVq36zwjjgzjwqgABJBNIPsgmCAgwBAD+wgS3W61P/wAAAABJRU5ErkJggg==')] opacity-20"></div>
         </div>
      </div>
    </div>
  );
};