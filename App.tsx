import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SplashScreen } from '@capacitor/splash-screen';
import { Fullscreen } from '@boengli/capacitor-fullscreen';
import { Card as CardType, GameRule, GameState, GameTheme, PeerData, SwapIndices } from './types';
import { CLASSIC_EMOJIS, CLASSIC_EXTRA_EMOJIS, HALLOWEEN_EMOJIS, HALLOWEEN_IMAGES, GAME_CONFIG, MATH_PAIRS, TRANSLATIONS } from './constants';
import { Card } from './components/Card';
import { HUD } from './components/HUD';
import { playSound, startBGM, stopBGM, setAudioPaused } from './utils/audio';

// Helper to generate 5-char codes (No 0, O, I, 1 to avoid confusion)
const generateRoomId = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 5; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

const MAX_MANA = 5;
const FOG_COST = 2;
const FOG_DURATION_MS = 5000;
const QUAKE_COST = 3;
const QUAKE_ANIM_MS = 6500;
const XRAY_COST = 4;
const XRAY_DURATION_MS = 3000;
const POWER_NOTICE_MS = 900;
const BATTLE_ROYALE_SECONDS = 120;
const BATTLE_ROYALE_RESET_DELAY_MS = 200;

const QUAKE_VARIANTS = {
  idle: { x: 0, y: 0, rotate: 0 },
  active: {
    x: [0, -14, 14, -12, 12, -8, 8, 0],
    y: [0, 8, -8, 6, -6, 4, -4, 0],
    rotate: [0, -3, 3, -2.5, 2.5, -1.5, 1.5, 0],
  },
};

const App: React.FC = () => {
  // --- State ---
  const [lang, setLang] = useState<'pt' | 'en'>('pt');
  const [pendingOpponent, setPendingOpponent] = useState<'multiplayer' | 'bot' | 'solo' | null>(null);
  const [pendingMultiplayerAction, setPendingMultiplayerAction] = useState<'create' | 'join' | null>(null);
  
  const [gameState, setGameState] = useState<GameState>({
    mode: 'name_select',
    status: 'lobby',
    isHost: false,
    roomId: null,
    playerName: '',
    opponentName: '',
    myScore: 0,
    opponentScore: 0,
    winner: null,
    elapsedTime: 0,
    myEndTime: null,
    opponentEndTime: null,
    combo: 0,
    ruleSet: 'classic',
    theme: 'classic',
    gridSize: 4,
    mana: 0,
    myRoundWins: 0,
    opponentRoundWins: 0,
    myTrophies: 0,
    opponentTrophies: 0,
    lastWinner: null,
    matchWinner: null,
    rematchRequestedByMe: false,
    rematchRequestedByOpponent: false,
  });

  const [myCards, setMyCards] = useState<CardType[]>([]);
  const [opponentCards, setOpponentCards] = useState<CardType[]>([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [shake, setShake] = useState(false);
  const [flashRed, setFlashRed] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [timer, setTimer] = useState(0);
  const [comboFlash, setComboFlash] = useState<number | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [matchPulseIds, setMatchPulseIds] = useState<number[]>([]);
  const [opponentPulseIds, setOpponentPulseIds] = useState<number[]>([]);
  const [isFogActive, setIsFogActive] = useState(false);
  const [isXrayActive, setIsXrayActive] = useState(false);
  const [isQuakeActive, setIsQuakeActive] = useState(false);
  const [roachRun, setRoachRun] = useState<{
    id: number;
    direction: 'left' | 'right';
    lanes: number[];
    rotations: number[];
    dead?: boolean;
    durationMs: number;
  } | null>(null);
  const [roachSplat, setRoachSplat] = useState<{ id: number; x: number; y: number } | null>(null);
  const [isOpponentFogActive, setIsOpponentFogActive] = useState(false);
  const [isOpponentXrayActive, setIsOpponentXrayActive] = useState(false);
  const [isOpponentQuakeActive, setIsOpponentQuakeActive] = useState(false);
  const [powerNotice, setPowerNotice] = useState<'fog' | 'quake' | 'xray' | null>(null);
  const [opponentPowerNotice, setOpponentPowerNotice] = useState<'fog' | 'quake' | 'xray' | null>(null);

  // --- Refs ---
  const peerRef = useRef<any>(null);
  const connRef = useRef<any>(null);
  const botIntervalRef = useRef<any>(null);
  const timerIntervalRef = useRef<any>(null);
  const connectionTimeoutRef = useRef<any>(null);
  const matchCheckTimeoutRef = useRef<any>(null);
  const fogTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const xrayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quakeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roachSpawnTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roachHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const roachSplatTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const oppFogTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const oppXrayTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const oppQuakeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const powerNoticeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opponentPowerNoticeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const matchPulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const opponentPulseTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const battleRoyaleResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMatchRef = useRef<number[] | null>(null);
  const pauseByVisibilityRef = useRef(false);
  
  // Timer Ref to avoid stale closures in async/bot logic
  const timerRef = useRef(0);
  useEffect(() => { timerRef.current = timer; }, [timer]);

  // Data Handler Ref to avoid stale closures in PeerJS listeners
  const handlePeerDataRef = useRef<(data: PeerData) => void>(() => {});

  const nameInputRef = useRef<HTMLInputElement>(null);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const grassRef = useRef<HTMLDivElement>(null);
  
  // Keep name in ref to ensure access inside callbacks
  const playerNameRef = useRef('');

  // Translations shortcut
  const t = TRANSLATIONS[lang] || TRANSLATIONS['pt'];
  const getBgmTrack = (state: GameState = gameState): 'menu' | 'gameplay' | 'halloween' | null => {
      if (state.status === 'ended') return null;
      const isMenu =
        state.mode === 'name_select' ||
        state.mode === 'menu' ||
        state.mode === 'rule_select' ||
        state.mode === 'multiplayer_select' ||
        state.mode === 'join_code' ||
        state.status === 'lobby' ||
        state.status === 'connecting';
      if (isMenu) return 'menu';
      return state.theme === 'halloween' ? 'halloween' : 'gameplay';
  };

  // --- Audio Warmup ---
  const handleInteraction = () => {
     playSound('click');
     const track = getBgmTrack();
     if (track) startBGM(track);
  };
  useEffect(() => {
      const initApp = async () => {
        try {
          await SplashScreen.hide();
        } catch (e) {
          console.log("Erro ao esconder splash screen", e);
        }
        try {
          await Fullscreen.activateImmersiveMode();
        } catch (e) {
          console.log("Erro ao ativar tela cheia", e);
        }
      };
      initApp();
  }, []);

  useEffect(() => {
      if (isPaused) {
          stopBGM();
          return;
      }
      const track = getBgmTrack();
      if (track) startBGM(track);
      else stopBGM();
  }, [gameState.mode, gameState.status, gameState.theme, isPaused]);

  useEffect(() => {
      const pauseGame = () => {
          setAudioPaused(true);
          pauseByVisibilityRef.current = true;
          if (gameState.status === 'playing' || gameState.status === 'waiting_opponent') {
              setIsPaused(true);
          }
      };
      const resumeGame = () => {
          if (!pauseByVisibilityRef.current) return;
          pauseByVisibilityRef.current = false;
          setAudioPaused(false);
          setIsPaused(false);
      };
      const handleVisibilityChange = () => {
          if (document.hidden) pauseGame();
          else resumeGame();
      };
      const handleBlur = () => pauseGame();
      const handleFocus = () => {
          if (!document.hidden) resumeGame();
      };

      document.addEventListener('visibilitychange', handleVisibilityChange);
      window.addEventListener('blur', handleBlur);
      window.addEventListener('focus', handleFocus);
      window.addEventListener('pagehide', handleBlur);
      window.addEventListener('pageshow', handleFocus);

      return () => {
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          window.removeEventListener('blur', handleBlur);
          window.removeEventListener('focus', handleFocus);
          window.removeEventListener('pagehide', handleBlur);
          window.removeEventListener('pageshow', handleFocus);
      };
  }, [gameState.status]);

  const toggleLanguage = () => {
      playSound('click');
      setLang(prev => prev === 'pt' ? 'en' : 'pt');
  };

  // --- Initialization ---
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const remoteId = urlParams.get('id');

    if (remoteId) {
       setGameState(prev => ({ ...prev, mode: 'name_select', roomId: remoteId, isHost: false }));
    }
    
    return () => {
        stopBGM();
        cleanupGameResources();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Side Effects for Game End ---
  useEffect(() => {
      if (gameState.status === 'ended' && !gameState.rematchRequestedByMe) {
          stopBGM();
          if (gameState.winner === 'me') {
              playSound('win');
              if (window.confetti) {
                  try {
                    window.confetti({ particleCount: 200, spread: 70, origin: { y: 0.6 }, shapes: ['square'] });
                  } catch(e) {}
              }
          } else if (gameState.winner === 'opponent') {
              playSound('lose');
          }
      }
  }, [gameState.status, gameState.winner]);

  const clearPowerUpTimeouts = () => {
    if (fogTimeoutRef.current) {
        clearTimeout(fogTimeoutRef.current);
        fogTimeoutRef.current = null;
    }
    if (xrayTimeoutRef.current) {
        clearTimeout(xrayTimeoutRef.current);
        xrayTimeoutRef.current = null;
    }
    if (quakeTimeoutRef.current) {
        clearTimeout(quakeTimeoutRef.current);
        quakeTimeoutRef.current = null;
    }
    if (oppFogTimeoutRef.current) {
        clearTimeout(oppFogTimeoutRef.current);
        oppFogTimeoutRef.current = null;
    }
    if (oppXrayTimeoutRef.current) {
        clearTimeout(oppXrayTimeoutRef.current);
        oppXrayTimeoutRef.current = null;
    }
    if (oppQuakeTimeoutRef.current) {
        clearTimeout(oppQuakeTimeoutRef.current);
        oppQuakeTimeoutRef.current = null;
    }
    if (powerNoticeTimeoutRef.current) {
        clearTimeout(powerNoticeTimeoutRef.current);
        powerNoticeTimeoutRef.current = null;
    }
    if (opponentPowerNoticeTimeoutRef.current) {
        clearTimeout(opponentPowerNoticeTimeoutRef.current);
        opponentPowerNoticeTimeoutRef.current = null;
    }
  };

  const clearJuiceTimeouts = () => {
    if (matchPulseTimeoutRef.current) {
        clearTimeout(matchPulseTimeoutRef.current);
        matchPulseTimeoutRef.current = null;
    }
    if (opponentPulseTimeoutRef.current) {
        clearTimeout(opponentPulseTimeoutRef.current);
        opponentPulseTimeoutRef.current = null;
    }
  };

  const clearBattleRoyaleReset = () => {
    if (battleRoyaleResetTimeoutRef.current) {
        clearTimeout(battleRoyaleResetTimeoutRef.current);
        battleRoyaleResetTimeoutRef.current = null;
    }
  };

  const resetPowerUpState = () => {
    clearPowerUpTimeouts();
    setIsFogActive(false);
    setIsXrayActive(false);
    setIsQuakeActive(false);
    setIsOpponentFogActive(false);
    setIsOpponentXrayActive(false);
    setIsOpponentQuakeActive(false);
    setPowerNotice(null);
    setOpponentPowerNotice(null);
  };

  const cleanupGameResources = () => {
    if(peerRef.current) {
        try { peerRef.current.destroy(); } catch(e) {}
        peerRef.current = null;
    }
    if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
    }
    if (botIntervalRef.current) {
        clearTimeout(botIntervalRef.current);
        botIntervalRef.current = null;
    }
    if (matchCheckTimeoutRef.current) {
        clearTimeout(matchCheckTimeoutRef.current);
        matchCheckTimeoutRef.current = null;
    }
    if (battleRoyaleResetTimeoutRef.current) {
        clearTimeout(battleRoyaleResetTimeoutRef.current);
        battleRoyaleResetTimeoutRef.current = null;
    }
    if (connectionTimeoutRef.current) {
        clearTimeout(connectionTimeoutRef.current);
        connectionTimeoutRef.current = null;
    }
    if (roachSpawnTimeoutRef.current) {
        clearTimeout(roachSpawnTimeoutRef.current);
        roachSpawnTimeoutRef.current = null;
    }
    if (roachHideTimeoutRef.current) {
        clearTimeout(roachHideTimeoutRef.current);
        roachHideTimeoutRef.current = null;
    }
    if (roachSplatTimeoutRef.current) {
        clearTimeout(roachSplatTimeoutRef.current);
        roachSplatTimeoutRef.current = null;
    }
    clearPowerUpTimeouts();
    clearJuiceTimeouts();
  };

  // --- Connection Logic ---

  const initPeer = (remoteId?: string) => {
    if (peerRef.current) {
        try { peerRef.current.destroy(); } catch(e) {}
        peerRef.current = null;
    }

    if (!window.Peer) {
        alert(t.alert_conn_error || "PeerJS not loaded");
        return;
    }

    // If I am the host, generate a short code. If client, let PeerJS gen a random ID for me.
    const myPeerId = remoteId ? undefined : generateRoomId();

    try {
        const peer = new window.Peer(myPeerId, { debug: 1 });
        peerRef.current = peer;

        peer.on('open', (id: string) => {
          if (remoteId) {
            setGameState(prev => ({ 
                ...prev, mode: 'multiplayer', status: 'connecting' 
            }));
            connectToHost(remoteId);
          } else {
            setGameState(prev => ({ 
                ...prev, mode: 'multiplayer', status: 'lobby', isHost: true, roomId: id 
            }));
          }
        });

        peer.on('connection', (conn: any) => {
            conn.on('open', () => {
                connRef.current = conn;
                setupConnectionListeners(conn);
                // Exchange Names
                sendMessage({ type: 'NAME_UPDATE', name: playerNameRef.current });
                if (!remoteId) startGameAsHost(conn);
            });
        });

        // Error Handling
        peer.on('error', (err: any) => {
            console.error("Peer Error:", err);
            
            if (err.type === 'unavailable-id') {
                if (!remoteId) {
                     setTimeout(() => initPeer(), 100);
                }
            } else if (err.type === 'peer-unavailable') {
                clearTimeout(connectionTimeoutRef.current);
                alert(`${t.room_code_label} "${remoteId}" not found!`);
                returnToMenu();
            } else {
                if (remoteId && gameState.status === 'connecting') {
                    alert(t.alert_conn_error);
                    returnToMenu();
                }
            }
        });
    } catch (e) {
        console.error("Failed to init peer:", e);
        alert(t.alert_peer_fail);
    }
  };

  const connectToHost = (hostId: string) => {
    const cleanId = hostId.toUpperCase();
    if (!peerRef.current) return;
    
    try {
        const conn = peerRef.current.connect(cleanId, { reliable: true });
        connRef.current = conn;

        connectionTimeoutRef.current = setTimeout(() => {
            if (!conn.open) {
                conn.close();
                alert(t.alert_conn_error);
                returnToMenu();
            }
        }, 10000); 

        conn.on('open', () => {
          clearTimeout(connectionTimeoutRef.current);
          setupConnectionListeners(conn);
          sendMessage({ type: 'NAME_UPDATE', name: playerNameRef.current });
        });
        
        conn.on('error', (err: any) => {
            console.error("Connection error", err);
        });
    } catch (e) {
        console.error("Connect Exception:", e);
        alert(t.alert_conn_error);
    }
  };

  const setupConnectionListeners = (conn: any) => {
    conn.off('data');
    conn.off('close');
    conn.off('error');

    // Use Ref to ensure we always call the latest handler version
    conn.on('data', (data: PeerData) => {
      handlePeerDataRef.current(data);
    });

    conn.on('close', () => {
        if (gameState.mode === 'multiplayer' && gameState.status !== 'lobby') {
            alert(t.alert_opp_disco);
        }
        returnToMenu();
    });
    conn.on('error', (err: any) => {
        console.error("Conn Error", err);
    });
  };

  const sendMessage = (data: PeerData) => {
    try {
        if (connRef.current && connRef.current.open) {
            connRef.current.send(data);
        }
    } catch (e) {
        console.warn("Network send error:", e);
    }
  };

  // --- Logic for Modes ---

  const startMultiplayerHost = () => {
      handleInteraction();
      setPendingOpponent(null);
      setPendingMultiplayerAction(null);
      initPeer();
  };

  const startBotGame = (ruleSetOverride?: GameRule, themeOverride?: GameTheme, gridOverride?: 4 | 5 | 6) => {
      handleInteraction();
      resetPowerUpState();
      clearJuiceTimeouts();
      clearBattleRoyaleReset();
      const shouldResetRounds = !!gameState.matchWinner;
      const nextTheme = themeOverride ?? gameState.theme;
      const nextGrid = gridOverride ?? gameState.gridSize;
      const nextRule = ruleSetOverride ?? gameState.ruleSet;
      const { myBoard, opponentBoard } = createDuelBoards(nextTheme, nextGrid, nextRule);
      setMyCards(myBoard);
      setOpponentCards(opponentBoard.map(c => ({...c, isFlipped: c.isMatched, isMatched: c.isMatched})));
      setFlippedIndices([]);
      setIsProcessing(false);
      pendingMatchRef.current = null;
      setMatchPulseIds([]);
      setOpponentPulseIds([]);
      setGameState(prev => ({
          ...prev, 
          mode: 'bot', 
          status: 'playing', 
          isHost: true, 
          myScore: 0, 
          opponentScore: 0, 
          winner: null, 
          combo: 0, 
          mana: 0,
          myEndTime: null, 
          opponentEndTime: null, 
          opponentName: 'CPU',
          matchWinner: null, 
          myRoundWins: shouldResetRounds ? 0 : prev.myRoundWins,
          opponentRoundWins: shouldResetRounds ? 0 : prev.opponentRoundWins,
          myTrophies: prev.myTrophies,
          opponentTrophies: prev.opponentTrophies,
          ruleSet: nextRule,
          theme: nextTheme,
          gridSize: nextGrid,
      }));
      setPendingOpponent(null);
      setTimer(0);
  };

  const startSoloGame = (ruleSetOverride?: GameRule, themeOverride?: GameTheme, gridOverride?: 4 | 5 | 6) => {
      handleInteraction();
      resetPowerUpState();
      clearJuiceTimeouts();
      clearBattleRoyaleReset();
      const nextTheme = themeOverride ?? gameState.theme;
      const nextGrid = gridOverride ?? gameState.gridSize;
      const nextRule = ruleSetOverride ?? gameState.ruleSet;
      const initialBoard = createSingleBoard(nextTheme, nextGrid, nextRule);
      setMyCards(initialBoard);
      setOpponentCards([]);
      setFlippedIndices([]);
      setIsProcessing(false);
      pendingMatchRef.current = null;
      setMatchPulseIds([]);
      setOpponentPulseIds([]);
      setGameState(prev => ({
          ...prev, mode: 'solo', status: 'playing', isHost: true, myScore: 0, opponentScore: 0, winner: null, combo: 0, mana: 0, myEndTime: null,
          ruleSet: nextRule,
          theme: nextTheme,
          gridSize: nextGrid
      }));
      setPendingOpponent(null);
      setTimer(0);
  };

  const returnToMenu = () => {
      // Soft reset without reloading page
      stopBGM();
      cleanupGameResources();
      resetPowerUpState();
      setIsPaused(false);
      if (typeof document !== 'undefined' && !document.hidden) {
          pauseByVisibilityRef.current = false;
      }
      setPendingOpponent(null);
      setPendingMultiplayerAction(null);
      setShowExitConfirm(false);

      // 1. Unbind listeners from connection to prevent "close" loop
      if (connRef.current) {
          try {
            connRef.current.off('data');
            connRef.current.off('close');
            connRef.current.off('error');
            connRef.current.off('open');
            connRef.current.close();
          } catch(e) {}
          connRef.current = null;
      }

      // Clean URL
      window.history.pushState({}, '', window.location.pathname);

      setMyCards([]);
      setOpponentCards([]);
      setMatchPulseIds([]);
      setOpponentPulseIds([]);
      setFlippedIndices([]);
      setIsProcessing(false);
      pendingMatchRef.current = null;
      
      setGameState(prev => ({
          mode: 'menu',
          status: 'lobby',
          isHost: false,
          roomId: null,
          playerName: prev.playerName,
          opponentName: '',
          myScore: 0,
          opponentScore: 0,
          winner: null,
          elapsedTime: 0,
          myEndTime: null,
          opponentEndTime: null,
          combo: 0,
          ruleSet: prev.ruleSet,
          theme: prev.theme,
          gridSize: prev.gridSize,
          mana: 0,
          myRoundWins: 0,
          opponentRoundWins: 0,
          myTrophies: 0,
          opponentTrophies: 0,
          lastWinner: null,
          matchWinner: null,
          rematchRequestedByMe: false,
          rematchRequestedByOpponent: false,
      }));
  };

  const isPairMatch = (card1: CardType | undefined, card2: CardType | undefined, ruleSet: GameRule) => {
    if (!card1 || !card2) return false;
    if (ruleSet === 'math') {
      return !!card1.pairKey && card1.pairKey === card2.pairKey && card1.pairType !== card2.pairType;
    }
    return card1.emoji === card2.emoji;
  };

  // --- Bot AI Loop ---
  const opponentCardsRef = useRef(opponentCards);
  useEffect(() => { opponentCardsRef.current = opponentCards; }, [opponentCards]);
  
  useEffect(() => {
    if (isPaused) {
         if (botIntervalRef.current) clearTimeout(botIntervalRef.current);
         botIntervalRef.current = null;
         return;
    }
    if (gameState.mode === 'bot' && (gameState.status === 'playing' || gameState.status === 'waiting_opponent')) {
         const runBot = () => {
            if (gameState.opponentEndTime) return;

            const currentCards = opponentCardsRef.current;
            const unmatchedCards = currentCards.filter(c => !c.isMatched);
            if (unmatchedCards.length === 0) return;

            const firstCard = unmatchedCards[Math.floor(Math.random() * unmatchedCards.length)];
            const secondCard = unmatchedCards.find(c => c.id !== firstCard.id && isPairMatch(firstCard, c, gameState.ruleSet));

            if (firstCard && secondCard) {
                setOpponentCards(prev => prev.map(c => 
                    (c.id === firstCard.id || c.id === secondCard.id) ? { ...c, isFlipped: true } : c
                ));
                if (gameState.status === 'playing') playSound('flip');

                setTimeout(() => {
                     setOpponentCards(prev => prev.map(c => 
                        (c.id === firstCard.id || c.id === secondCard.id) ? { ...c, isMatched: true } : c
                    ));
                    triggerMatchPulse([firstCard.id, secondCard.id], 'opponent');
                    
                    if (gameState.status === 'playing') playSound('match', 0);
                    
                    setGameState(prev => {
                         const newScore = prev.opponentScore + 1;
            if (newScore >= getTotalPairs(prev.gridSize)) {
                return handleBotFinish(prev, newScore);
            }
                         return { ...prev, opponentScore: newScore };
                    });
                }, 800);
            }
            const nextDelay = Math.random() * 2000 + 2500; 
            botIntervalRef.current = setTimeout(runBot, nextDelay);
         };
         
         if (!botIntervalRef.current) {
             botIntervalRef.current = setTimeout(runBot, 2000);
         }
         
         return () => {
             if (botIntervalRef.current) clearTimeout(botIntervalRef.current);
             botIntervalRef.current = null;
         };
    }
  }, [gameState.mode, gameState.status, gameState.opponentEndTime, gameState.ruleSet, isPaused]);

  const handleBotFinish = (prev: GameState, finalScore: number): GameState => {
      const finishTime = timerRef.current * 1000;
      const newState = { ...prev, opponentScore: finalScore, opponentEndTime: finishTime };
      return computeGameEndState(newState);
  };

  // --- Main Timer ---
  useEffect(() => {
    const isTimeAttack = gameState.ruleSet === 'battle_royale' && gameState.mode === 'solo';
    if (!isPaused && (gameState.status === 'playing' || gameState.status === 'waiting_opponent') && gameState.mode !== 'menu') {
          timerIntervalRef.current = setInterval(() => {
              setTimer(prev => {
                  if (isTimeAttack && prev >= BATTLE_ROYALE_SECONDS) return prev;
                  return prev + 1;
              });
          }, 1000);
          return () => clearInterval(timerIntervalRef.current);
      }
    if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
    }
  }, [gameState.status, gameState.mode, gameState.ruleSet, isPaused]);

  useEffect(() => {
    if (gameState.ruleSet !== 'battle_royale' || gameState.mode !== 'solo') return;
    if (isPaused || gameState.status !== 'playing') return;
    if (timer < BATTLE_ROYALE_SECONDS) return;
    playSound('finish');
    setGameState(prev => {
        if (prev.status === 'ended') return prev;
        const finishedState = { ...prev, myEndTime: BATTLE_ROYALE_SECONDS * 1000 };
        return computeGameEndState(finishedState);
    });
  }, [timer, gameState.ruleSet, gameState.mode, gameState.status, isPaused]);

  useEffect(() => {
    if (gameState.status !== 'playing' || isPaused) {
        if (roachSpawnTimeoutRef.current) {
            clearTimeout(roachSpawnTimeoutRef.current);
            roachSpawnTimeoutRef.current = null;
        }
        if (roachHideTimeoutRef.current) {
            clearTimeout(roachHideTimeoutRef.current);
            roachHideTimeoutRef.current = null;
        }
        if (roachSplatTimeoutRef.current) {
            clearTimeout(roachSplatTimeoutRef.current);
            roachSplatTimeoutRef.current = null;
        }
        setRoachRun(null);
        setRoachSplat(null);
        return;
    }

    let cancelled = false;
    const scheduleRoach = () => {
        if (cancelled) return;
        const delay = 6000 + Math.random() * 9000;
        roachSpawnTimeoutRef.current = setTimeout(() => {
            if (cancelled) return;
            const direction = Math.random() > 0.5 ? 'right' : 'left';
            const makeLane = () => Math.round(Math.random() * 230) + 20;
            const points = 7;
            const lanes: number[] = [];
            for (let i = 0; i < points; i++) {
                let lane = makeLane();
                let attempts = 0;
                const minDelta = i <= 1 ? 70 : 40;
                while (i > 0 && Math.abs(lane - lanes[i - 1]) < minDelta && attempts < 12) {
                    lane = makeLane();
                    attempts += 1;
                }
                lanes.push(lane);
            }
            if (Math.abs(lanes[points - 1] - lanes[0]) < 60) {
                lanes[points - 1] = makeLane();
            }
            const screenWidth = typeof window !== 'undefined' ? window.innerWidth : 960;
            const segmentDx = Math.max(screenWidth / (points - 1), 160);
            const rotations: number[] = [];
            const dx = direction === 'right' ? segmentDx : -segmentDx;
            for (let i = 0; i < points - 1; i++) {
                const dy = -(lanes[i + 1] - lanes[i]);
                const angle = Math.atan2(dy, dx) * (180 / Math.PI) + 90;
                rotations.push(Math.round(angle));
            }
            rotations.push(rotations[rotations.length - 1] ?? (direction === 'right' ? 90 : -90));
            const durationMs = 4600 + Math.random() * 2600;
            setRoachRun({ id: Date.now(), direction, lanes, rotations, dead: false, durationMs });
            if (roachHideTimeoutRef.current) {
                clearTimeout(roachHideTimeoutRef.current);
            }
            roachHideTimeoutRef.current = setTimeout(() => {
                setRoachRun(null);
                roachHideTimeoutRef.current = null;
            }, durationMs + 100);
            scheduleRoach();
        }, delay);
    };

    scheduleRoach();

    return () => {
        cancelled = true;
        if (roachSpawnTimeoutRef.current) {
            clearTimeout(roachSpawnTimeoutRef.current);
            roachSpawnTimeoutRef.current = null;
        }
        if (roachHideTimeoutRef.current) {
            clearTimeout(roachHideTimeoutRef.current);
            roachHideTimeoutRef.current = null;
        }
        setRoachRun(null);
    };
  }, [gameState.status, isPaused]);

  // --- Game Mechanics ---

  const getTotalPairs = (gridSize: number) => Math.floor((gridSize * gridSize) / 2);

  const shuffleArray = <T,>(values: T[]) => {
    const array = [...values];
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  };

  type DeckItem = {
    label: string;
    pairKey?: string;
    pairType?: 'operation' | 'result';
  };

  const getFreeIcon = (theme: GameTheme) => (theme === 'halloween' ? '🧪' : '🆓');

  const buildMathDeckItems = (gridSize: number, theme: GameTheme) => {
    const totalPairs = getTotalPairs(gridSize);
    const pool = shuffleArray(MATH_PAIRS);
    const selection = pool.slice(0, Math.min(totalPairs, pool.length));
    const items: DeckItem[] = [];
    selection.forEach((pair, index) => {
      const pairKey = `${pair.operation}=${pair.result}-${index}`;
      items.push({ label: pair.operation, pairKey, pairType: 'operation' });
      items.push({ label: pair.result, pairKey, pairType: 'result' });
    });
    if (gridSize % 2 !== 0) {
      items.push({ label: getFreeIcon(theme) });
    }
    return items;
  };

  const buildDeckItems = (theme: GameTheme, gridSize: number, ruleSet: GameRule) => {
    if (ruleSet === 'math') {
      return buildMathDeckItems(gridSize, theme);
    }
    const basePool = theme === 'halloween'
      ? [...HALLOWEEN_IMAGES, ...HALLOWEEN_EMOJIS]
      : [...CLASSIC_EMOJIS, ...CLASSIC_EXTRA_EMOJIS];
    const pool = shuffleArray(basePool);
    const totalPairs = getTotalPairs(gridSize);
    const selection = pool.slice(0, Math.min(totalPairs, pool.length));
    const items = [...selection, ...selection];
    const needsFreeCard = gridSize % 2 !== 0;
    if (needsFreeCard) {
      items.push(getFreeIcon(theme));
    }
    return items.map((label) => ({ label }));
  };

  const buildBoardFromItems = (items: DeckItem[]): CardType[] => {
    const shuffled = shuffleArray(items);
    return shuffled.map((item, index) => ({
      id: index,
      emoji: item.label,
      isFlipped: false,
      isMatched: false,
      pairKey: item.pairKey,
      pairType: item.pairType
    }));
  };

  const areBoardsIdentical = (a: CardType[], b: CardType[]) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i].emoji !== b[i].emoji) return false;
      if (a[i].pairKey !== b[i].pairKey) return false;
      if (a[i].pairType !== b[i].pairType) return false;
    }
    return true;
  };

  const createSingleBoard = (
    theme: GameTheme = gameState.theme,
    gridSize: number = gameState.gridSize,
    ruleSet: GameRule = gameState.ruleSet
  ): CardType[] => {
    const items = buildDeckItems(theme, gridSize, ruleSet);
    return buildBoardFromItems(items);
  };

  const createDuelBoards = (
    theme: GameTheme = gameState.theme,
    gridSize: number = gameState.gridSize,
    ruleSet: GameRule = gameState.ruleSet
  ) => {
    const items = buildDeckItems(theme, gridSize, ruleSet);
    const myBoard = buildBoardFromItems(items);
    let opponentBoard = buildBoardFromItems(items);
    let attempts = 0;
    while (areBoardsIdentical(myBoard, opponentBoard) && attempts < 4) {
      opponentBoard = buildBoardFromItems(items);
      attempts += 1;
    }
    return { myBoard, opponentBoard };
  };


  const startGameAsHost = (conn: any) => {
    const { myBoard, opponentBoard } = createDuelBoards(gameState.theme, gameState.gridSize, gameState.ruleSet);
    resetRoundState(myBoard, opponentBoard, false, gameState.ruleSet, gameState.theme, gameState.gridSize); 
    try {
       conn.send({ type: 'SYNC_BOARD', board: opponentBoard, opponentBoard: myBoard, resetSeries: false, ruleSet: gameState.ruleSet, theme: gameState.theme, gridSize: gameState.gridSize } as PeerData);
    } catch(e) { console.warn("Failed to send start game"); }
  };

  // UPDATED: Accepts seriesWinner state directly
  const restartGameHost = (currentMatchWinner: 'me' | 'opponent' | null) => {
      const { myBoard, opponentBoard } = createDuelBoards(gameState.theme, gameState.gridSize, gameState.ruleSet);
      const shouldResetSeries = !!currentMatchWinner;
      
      resetRoundState(myBoard, opponentBoard, shouldResetSeries, gameState.ruleSet, gameState.theme, gameState.gridSize);
      sendMessage({ type: 'RESTART', board: opponentBoard, opponentBoard: myBoard, resetSeries: shouldResetSeries, ruleSet: gameState.ruleSet, theme: gameState.theme, gridSize: gameState.gridSize });
  };

  const resetRoundState = (board: CardType[], opponentBoard: CardType[] | null = null, resetSeries: boolean = false, ruleSet?: GameRule, theme?: GameTheme, gridSize?: 4 | 5 | 6) => {
      if (!Array.isArray(board)) return; 
      resetPowerUpState();
      clearJuiceTimeouts();
      clearBattleRoyaleReset();
      setMyCards(board);
      setOpponentCards(opponentBoard ? opponentBoard.map(c => ({...c, isFlipped: c.isMatched, isMatched: c.isMatched})) : []);
      setFlippedIndices([]);
      setIsProcessing(false);
      pendingMatchRef.current = null;
      setMatchPulseIds([]);
      setOpponentPulseIds([]);
      setGameState(prev => ({ 
          ...prev, status: 'playing', myScore: 0, opponentScore: 0, winner: null,
          rematchRequestedByMe: false, rematchRequestedByOpponent: false,
          myEndTime: null, opponentEndTime: null, combo: 0,
          ruleSet: ruleSet ?? prev.ruleSet,
          theme: theme ?? prev.theme,
          gridSize: gridSize ?? prev.gridSize,
          mana: 0,
          matchWinner: null, 
          myRoundWins: resetSeries ? 0 : prev.myRoundWins,
          opponentRoundWins: resetSeries ? 0 : prev.opponentRoundWins,
          myTrophies: prev.myTrophies,
          opponentTrophies: prev.opponentTrophies
      }));
      setTimer(0);
      playSound('flip');
  };

  const handlePeerData = (data: PeerData) => {
    if (!data || !data.type) return;

    switch (data.type) {
      case 'NAME_UPDATE':
        setGameState(prev => ({ ...prev, opponentName: data.name }));
        break;
      
      case 'SYNC_BOARD':
        if (data.board) resetRoundState(data.board, data.opponentBoard ?? data.board, data.resetSeries, data.ruleSet, data.theme, data.gridSize);
        break;
      
      case 'OPPONENT_MATCH':
        playSound('match', data.combo || 0);
        if (data.cardIds && Array.isArray(data.cardIds)) {
             setOpponentCards(prev => prev.map(card => 
                data.cardIds.includes(card.id) ? { ...card, isMatched: true, isFlipped: true } : card
            ));
            triggerMatchPulse(data.cardIds, 'opponent');
        }
        setGameState(prev => ({ ...prev, opponentScore: prev.opponentScore + 1 }));
        break;

       case 'PLAYER_FINISHED':
           setGameState(prev => {
               const newState = { ...prev, opponentEndTime: data.time, opponentScore: getTotalPairs(prev.gridSize) };
               return computeGameEndState(newState);
           });
           break;

      case 'POWER_UP':
           if (data.kind === 'fog') {
               applyFogToMyBoard();
           }
           if (data.kind === 'quake') {
               applyEarthquakeToMyBoard(data.indices);
           }
           if (data.kind === 'xray') {
               applyXrayToOpponentBoard();
           }
           break;

       case 'REMATCH_REQ':
           setGameState(prev => {
               const newState = { ...prev, rematchRequestedByOpponent: true };
               if (newState.rematchRequestedByMe && newState.rematchRequestedByOpponent && prev.isHost) {
                   // UPDATED: Pass the fresh matchWinner state to the restart function
                   setTimeout(() => restartGameHost(prev.matchWinner), 500);
               }
               return newState;
           });
           break;
        
       case 'RESTART':
           if (data.board) resetRoundState(data.board, data.opponentBoard ?? data.board, data.resetSeries, data.ruleSet, data.theme, data.gridSize);
           break;
    }
  };

  // Update Ref every render so the Peer listener uses the latest logic
  useEffect(() => {
      handlePeerDataRef.current = handlePeerData;
  });

  useEffect(() => {
      if (isPaused) {
          if (matchCheckTimeoutRef.current) {
              clearTimeout(matchCheckTimeoutRef.current);
              matchCheckTimeoutRef.current = null;
          }
          return;
      }
      if (pendingMatchRef.current && flippedIndices.length === 2 && isProcessing) {
          checkForMatch(pendingMatchRef.current);
      }
  }, [isPaused]);

  // Pure function to calculate game end state without side effects or recursive setStates
  const computeGameEndState = (state: GameState): GameState => {
      let winner: 'me' | 'opponent' | 'draw' | null = null;
      let status = state.status;

      // Solo Mode Check
      if (state.mode === 'solo' && state.myEndTime) {
          winner = 'me';
          status = 'ended';
      }
      // Multiplayer/Bot Check: Both finished
      else if (state.myEndTime !== null && state.opponentEndTime !== null) {
          if (state.myEndTime < state.opponentEndTime) winner = 'me';
          else if (state.myEndTime > state.opponentEndTime) winner = 'opponent';
          else winner = 'draw';
          status = 'ended';
      }
      // One finished, waiting for other
      else if (state.myEndTime !== null && state.opponentEndTime === null) {
          status = 'waiting_opponent';
          return { ...state, status };
      }
      else {
          // No one finished or only opponent finished (handled by incoming message normally)
          return state;
      }

      // Calculate round wins and series trophies if ended
      let newMyRounds = state.myRoundWins;
      let newOppRounds = state.opponentRoundWins;
      let newMyTrophies = state.myTrophies;
      let newOppTrophies = state.opponentTrophies;
      let seriesWinner: 'me' | 'opponent' | null = state.matchWinner;

      if (state.mode !== 'solo' && !seriesWinner) {
          if (winner === 'me') {
              newMyRounds += 1;
          } else if (winner === 'opponent') {
              newOppRounds += 1;
          }

          if (newMyRounds >= 3) {
              seriesWinner = 'me';
              newMyTrophies += 1;
              newMyRounds = 0;
              newOppRounds = 0;
          }
          if (newOppRounds >= 3) {
              seriesWinner = 'opponent';
              newOppTrophies += 1;
              newMyRounds = 0;
              newOppRounds = 0;
          }
      }

      return {
          ...state,
          status: 'ended',
          winner: winner,
          myRoundWins: newMyRounds,
          opponentRoundWins: newOppRounds,
          myTrophies: newMyTrophies,
          opponentTrophies: newOppTrophies,
          lastWinner: winner === 'draw' ? state.lastWinner : winner,
          matchWinner: seriesWinner
      };
  };

  const resetBattleRoyaleBoard = () => {
    if (gameState.ruleSet !== 'battle_royale' || gameState.mode !== 'solo') return;
    if (gameState.status !== 'playing') return;
    if (timerRef.current >= BATTLE_ROYALE_SECONDS) return;
    const nextBoard = createSingleBoard(gameState.theme, gameState.gridSize, gameState.ruleSet);
    setMyCards(nextBoard);
    setFlippedIndices([]);
    setIsProcessing(false);
    pendingMatchRef.current = null;
    setMatchPulseIds([]);
  };

  const scheduleBattleRoyaleReset = () => {
    if (battleRoyaleResetTimeoutRef.current) {
        clearTimeout(battleRoyaleResetTimeoutRef.current);
    }
    battleRoyaleResetTimeoutRef.current = setTimeout(() => {
        resetBattleRoyaleBoard();
        battleRoyaleResetTimeoutRef.current = null;
    }, BATTLE_ROYALE_RESET_DELAY_MS);
  };

  const handleCardClick = (id: number) => {
    if (isProcessing || isPaused || gameState.status !== 'playing') return;

    playSound('flip');
    setMyCards(prev => prev.map(c => c.id === id ? { ...c, isFlipped: true } : c));
    
    const newFlipped = [...flippedIndices, id];
    setFlippedIndices(newFlipped);

    if (newFlipped.length === 2) {
      setIsProcessing(true);
      checkForMatch(newFlipped);
    }
  };

  const checkForMatch = (indices: number[]) => {
    const [id1, id2] = indices;
    const card1 = myCards.find(c => c.id === id1);
    const card2 = myCards.find(c => c.id === id2);
    pendingMatchRef.current = indices;

    if (isPairMatch(card1, card2, gameState.ruleSet)) {
      matchCheckTimeoutRef.current = setTimeout(() => {
        const totalPairs = getTotalPairs(gameState.gridSize);
        const matchedCount = myCards.filter(c => c.isMatched).length + 2;
        const shouldResetBattleRoyale =
          gameState.ruleSet === 'battle_royale' &&
          gameState.mode === 'solo' &&
          matchedCount >= totalPairs * 2;

        const newCombo = gameState.combo + 1;
        playSound('match', newCombo);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(30);
        }
        
        if (newCombo > 1) {
            setComboFlash(newCombo);
            setTimeout(() => setComboFlash(null), 800);
        }

        setMyCards(prev => prev.map(c => indices.includes(c.id) ? { ...c, isMatched: true } : c));
        triggerMatchPulse(indices, 'me');
        setFlippedIndices([]);
        setIsProcessing(false);
        pendingMatchRef.current = null;
        
        setGameState(prev => {
            const newScore = prev.myScore + 1;
            const nextMana = (prev.ruleSet === 'battle' || prev.mode === 'solo')
              ? Math.min(MAX_MANA, prev.mana + 1)
              : prev.mana;
            const updatedState = { ...prev, myScore: newScore, combo: newCombo, mana: nextMana };
            
            const isBattleRoyale = prev.ruleSet === 'battle_royale' && prev.mode === 'solo';
            if (!isBattleRoyale && newScore >= getTotalPairs(prev.gridSize)) {
                const finishTime = timerRef.current * 1000;
                playSound('finish');
                const finishedState = { ...updatedState, myEndTime: finishTime };
                if (prev.mode === 'multiplayer') {
                    sendMessage({ type: 'PLAYER_FINISHED', time: finishTime });
                }
                return computeGameEndState(finishedState);
            }
            return updatedState;
        });

        if (gameState.mode === 'multiplayer') {
             sendMessage({ type: 'OPPONENT_MATCH', cardIds: indices, combo: newCombo });
        }
        if (shouldResetBattleRoyale) {
            scheduleBattleRoyaleReset();
        }
      }, 300);

    } else {
      matchCheckTimeoutRef.current = setTimeout(() => {
        playSound('error');
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(60);
        }
        setMyCards(prev => prev.map(c => indices.includes(c.id) ? { ...c, isFlipped: false } : c));
        setFlippedIndices([]);
        setIsProcessing(false);
        pendingMatchRef.current = null;
        triggerRedFlash();
        triggerShake();
        setGameState(prev => ({ ...prev, combo: 0 }));
      }, GAME_CONFIG.FLIP_DELAY);
    }
  };

  const canUsePowerUps = !isPaused && gameState.status === 'playing' && (gameState.ruleSet === 'battle' || gameState.mode === 'solo');
  const showPowerPanel = canUsePowerUps;
  const showOffensePowers = gameState.ruleSet === 'battle' && gameState.mode !== 'solo';
  const hasOpponentBoard = opponentCards.length > 0 && gameState.mode !== 'solo';
  const powerTargetsSelf = !hasOpponentBoard;
  const isFogBlocked = powerTargetsSelf ? isFogActive : isOpponentFogActive;
  const isXrayBlocked = isXrayActive;

  const normalizeSwapPairs = (indices?: SwapIndices | SwapIndices[]) => {
    if (!indices) return null;
    const first = (indices as SwapIndices[])[0];
    return Array.isArray(first) ? (indices as SwapIndices[]) : [indices as SwapIndices];
  };

  const getQuakeSwapCount = (gridSize: number) => {
    if (gridSize >= 6) return 8;
    if (gridSize === 5) return 6;
    return 4;
  };

  const pickHiddenSwapPairs = (cards: CardType[], swapCount: number) => {
    const hiddenIndices = cards
        .map((card, index) => (!card.isMatched && !card.isFlipped ? index : -1))
        .filter(index => index >= 0);
    if (hiddenIndices.length < 2) return null;
    const shuffled = shuffleArray(hiddenIndices);
    const maxPairs = Math.min(Math.floor(shuffled.length / 2), swapCount);
    const pairs: SwapIndices[] = [];
    for (let i = 0; i < maxPairs; i++) {
        const firstIndex = shuffled[i * 2];
        const secondIndex = shuffled[i * 2 + 1];
        if (typeof firstIndex === 'number' && typeof secondIndex === 'number') {
            pairs.push([firstIndex, secondIndex]);
        }
    }
    return pairs.length ? pairs : null;
  };

  const triggerPowerNotice = (kind: 'fog' | 'quake' | 'xray', target: 'me' | 'opponent') => {
    if (target === 'me') {
        setPowerNotice(kind);
        if (powerNoticeTimeoutRef.current) {
            clearTimeout(powerNoticeTimeoutRef.current);
        }
        powerNoticeTimeoutRef.current = setTimeout(() => {
            setPowerNotice(null);
            powerNoticeTimeoutRef.current = null;
        }, POWER_NOTICE_MS);
    } else {
        setOpponentPowerNotice(kind);
        if (opponentPowerNoticeTimeoutRef.current) {
            clearTimeout(opponentPowerNoticeTimeoutRef.current);
        }
        opponentPowerNoticeTimeoutRef.current = setTimeout(() => {
            setOpponentPowerNotice(null);
            opponentPowerNoticeTimeoutRef.current = null;
        }, POWER_NOTICE_MS);
    }
  };

  const sendPowerUp = (payload: { kind: 'fog' | 'quake' | 'xray'; indices?: SwapIndices | SwapIndices[]; revealIds?: number[] }) => {
    if (gameState.mode === 'multiplayer') {
        sendMessage({ type: 'POWER_UP', ...payload });
    }
  };

  const applyFogToMyBoard = () => {
    setIsFogActive(true);
    triggerPowerNotice('fog', 'me');
    if (fogTimeoutRef.current) {
        clearTimeout(fogTimeoutRef.current);
    }
    fogTimeoutRef.current = setTimeout(() => {
        setIsFogActive(false);
        fogTimeoutRef.current = null;
    }, FOG_DURATION_MS);
  };

  const applyFogToOpponentBoard = () => {
    setIsOpponentFogActive(true);
    triggerPowerNotice('fog', 'opponent');
    if (oppFogTimeoutRef.current) {
        clearTimeout(oppFogTimeoutRef.current);
    }
    oppFogTimeoutRef.current = setTimeout(() => {
        setIsOpponentFogActive(false);
        oppFogTimeoutRef.current = null;
    }, FOG_DURATION_MS);
  };

  const applyEarthquakeToMyBoard = (indices?: SwapIndices | SwapIndices[]) => {
    setIsQuakeActive(true);
    triggerPowerNotice('quake', 'me');
    triggerShake(520);
    if (quakeTimeoutRef.current) {
        clearTimeout(quakeTimeoutRef.current);
    }
    quakeTimeoutRef.current = setTimeout(() => {
        setIsQuakeActive(false);
        quakeTimeoutRef.current = null;
    }, QUAKE_ANIM_MS);

    setMyCards(prev => {
        const nextCards = [...prev];
        const swapPairs = normalizeSwapPairs(indices) ?? pickHiddenSwapPairs(nextCards, getQuakeSwapCount(gameState.gridSize));
        if (!swapPairs) return nextCards;
        swapPairs.forEach(([firstIndex, secondIndex]) => {
            if (
                firstIndex < 0 ||
                secondIndex < 0 ||
                firstIndex >= nextCards.length ||
                secondIndex >= nextCards.length ||
                firstIndex === secondIndex
            ) {
                return;
            }
            [nextCards[firstIndex], nextCards[secondIndex]] = [nextCards[secondIndex], nextCards[firstIndex]];
        });
        return nextCards;
    });
  };

  const applyEarthquakeToOpponentBoard = (indices?: SwapIndices | SwapIndices[]) => {
    setIsOpponentQuakeActive(true);
    triggerPowerNotice('quake', 'opponent');
    triggerShake(520);
    if (oppQuakeTimeoutRef.current) {
        clearTimeout(oppQuakeTimeoutRef.current);
    }
    oppQuakeTimeoutRef.current = setTimeout(() => {
        setIsOpponentQuakeActive(false);
        oppQuakeTimeoutRef.current = null;
    }, QUAKE_ANIM_MS);

    setOpponentCards(prev => {
        const nextCards = [...prev];
        const swapPairs = normalizeSwapPairs(indices) ?? pickHiddenSwapPairs(nextCards, getQuakeSwapCount(gameState.gridSize));
        if (!swapPairs) return nextCards;
        swapPairs.forEach(([firstIndex, secondIndex]) => {
            if (
                firstIndex < 0 ||
                secondIndex < 0 ||
                firstIndex >= nextCards.length ||
                secondIndex >= nextCards.length ||
                firstIndex === secondIndex
            ) {
                return;
            }
            [nextCards[firstIndex], nextCards[secondIndex]] = [nextCards[secondIndex], nextCards[firstIndex]];
        });
        return nextCards;
    });
  };

  const applyXrayToMyBoard = () => {
    setIsXrayActive(true);
    triggerPowerNotice('xray', 'me');
    if (xrayTimeoutRef.current) {
        clearTimeout(xrayTimeoutRef.current);
    }
    xrayTimeoutRef.current = setTimeout(() => {
        setIsXrayActive(false);
        xrayTimeoutRef.current = null;
    }, XRAY_DURATION_MS);
  };

  const applyXrayToOpponentBoard = () => {
    setIsOpponentXrayActive(true);
    triggerPowerNotice('xray', 'opponent');
    if (oppXrayTimeoutRef.current) {
        clearTimeout(oppXrayTimeoutRef.current);
    }
    oppXrayTimeoutRef.current = setTimeout(() => {
        setIsOpponentXrayActive(false);
        oppXrayTimeoutRef.current = null;
    }, XRAY_DURATION_MS);
  };

  const spendMana = (cost: number) => {
    if (!canUsePowerUps || gameState.mana < cost) return false;
    setGameState(prev => ({ ...prev, mana: Math.max(0, prev.mana - cost) }));
    return true;
  };

  const activateFog = () => {
    if (gameState.mode === 'solo') return;
    if (powerTargetsSelf) {
        if (isFogActive) return;
        if (!spendMana(FOG_COST)) return;
        applyFogToMyBoard();
        return;
    }
    if (isOpponentFogActive) return;
    if (!spendMana(FOG_COST)) return;
    applyFogToOpponentBoard();
    sendPowerUp({ kind: 'fog' });
  };

  const triggerEarthquake = () => {
    if (!canUsePowerUps) return;
    if (gameState.mode === 'solo') return;
    if (!spendMana(QUAKE_COST)) return;
    const targetCards = powerTargetsSelf ? myCards : opponentCards;
    const swapPairs = pickHiddenSwapPairs(targetCards, getQuakeSwapCount(gameState.gridSize));
    if (!swapPairs) return;
    if (powerTargetsSelf) {
        applyEarthquakeToMyBoard(swapPairs);
        return;
    }
    applyEarthquakeToOpponentBoard(swapPairs);
    sendPowerUp({ kind: 'quake', indices: swapPairs });
  };

  const activateXray = () => {
    if (!canUsePowerUps) return;
    if (isXrayActive) return;
    const hasHiddenCards = myCards.some(card => !card.isMatched && !card.isFlipped);
    if (!hasHiddenCards) return;
    if (!spendMana(XRAY_COST)) return;
    applyXrayToMyBoard();
    if (gameState.mode === 'multiplayer') {
        sendPowerUp({ kind: 'xray' });
    }
  };

  const handleRematchClick = () => {
      playSound('click');
      const track = getBgmTrack();
      if (track) startBGM(track); 
      setGameState(prev => {
          const newState = { ...prev, rematchRequestedByMe: true };
          if (prev.mode === 'multiplayer') {
              sendMessage({ type: 'REMATCH_REQ' });
              if (prev.isHost && newState.rematchRequestedByOpponent) {
                  setTimeout(() => restartGameHost(prev.matchWinner), 500);
              }
          } else {
              if (prev.mode === 'bot') startBotGame();
              if (prev.mode === 'solo') startSoloGame();
          }
          return newState;
      });
  };

  // --- Handlers for New Screens ---

  const handleNameSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      handleInteraction();
      const name = nameInputRef.current?.value.trim().toUpperCase();
      
      if (!name) {
          alert(t.alert_name_empty);
          return;
      }
      
      playerNameRef.current = name;
      const remoteId = gameState.roomId; 
      
      setGameState(prev => ({ ...prev, playerName: name }));
      
      if (remoteId) {
          initPeer(remoteId);
      } else {
          setGameState(prev => ({ ...prev, mode: 'menu', playerName: name }));
      }
  };

  const handleCodeSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const code = codeInputRef.current?.value.trim().toUpperCase();
      if (code && code.length === 5) {
          handleInteraction();
          setPendingOpponent(null);
          setPendingMultiplayerAction(null);
          initPeer(code);
      } else {
          alert(t.alert_code_invalid);
      }
  };

  const handleOpponentSelect = (choice: 'multiplayer' | 'bot' | 'solo') => {
      playSound('click');
      setPendingOpponent(choice);
      setPendingMultiplayerAction(null);
      if (choice === 'multiplayer') {
          setGameState(prev => ({
              ...prev,
              mode: 'multiplayer_select',
              ruleSet: prev.ruleSet === 'battle_royale' ? 'classic' : prev.ruleSet
          }));
          return;
      }
      setGameState(prev => ({
          ...prev,
          mode: 'rule_select',
          ruleSet: choice !== 'solo' && prev.ruleSet === 'battle_royale' ? 'classic' : prev.ruleSet
      }));
  };

  const handleRuleSelect = (rule: GameRule) => {
      playSound('click');
      setGameState(prev => ({ ...prev, ruleSet: rule }));
  };

  const handleStartMatch = () => {
      playSound('click');
      if (pendingOpponent === 'multiplayer') {
          if (pendingMultiplayerAction === 'create') {
              startMultiplayerHost();
              return;
          }
          setGameState(prev => ({ ...prev, mode: 'multiplayer_select' }));
          return;
      }
      if (pendingOpponent === 'bot') {
          startBotGame(gameState.ruleSet, gameState.theme, gameState.gridSize);
          return;
      }
      if (pendingOpponent === 'solo') {
          startSoloGame(gameState.ruleSet, gameState.theme, gameState.gridSize);
          return;
      }
  };

  const handleRoachClick = (event: React.MouseEvent<HTMLDivElement>) => {
      event.stopPropagation();
      if (!roachRun || roachRun.dead) return;
      playSound('click');
      setRoachRun(prev => (prev ? { ...prev, dead: true } : prev));

      const rect = grassRef.current?.getBoundingClientRect();
      if (rect) {
          const x = event.clientX - rect.left;
          const y = event.clientY - rect.top;
          setRoachSplat({ id: Date.now(), x, y });
          if (roachSplatTimeoutRef.current) {
              clearTimeout(roachSplatTimeoutRef.current);
          }
          roachSplatTimeoutRef.current = setTimeout(() => {
              setRoachSplat(null);
              roachSplatTimeoutRef.current = null;
          }, 900);
      }

      if (roachHideTimeoutRef.current) {
          clearTimeout(roachHideTimeoutRef.current);
      }
      roachHideTimeoutRef.current = setTimeout(() => {
          setRoachRun(null);
          roachHideTimeoutRef.current = null;
      }, 240);
  };

  // --- Render Helpers ---

  const triggerRedFlash = () => {
    setFlashRed(true);
    setTimeout(() => setFlashRed(false), 300);
  };

  const triggerShake = (duration = 280) => {
    setShake(true);
    setTimeout(() => setShake(false), duration);
  };

  const triggerMatchPulse = (ids: number[], target: 'me' | 'opponent') => {
    if (target === 'me') {
        if (matchPulseTimeoutRef.current) {
            clearTimeout(matchPulseTimeoutRef.current);
        }
        setMatchPulseIds(ids);
        matchPulseTimeoutRef.current = setTimeout(() => {
            setMatchPulseIds([]);
            matchPulseTimeoutRef.current = null;
        }, 600);
        return;
    }
    if (opponentPulseTimeoutRef.current) {
        clearTimeout(opponentPulseTimeoutRef.current);
    }
    setOpponentPulseIds(ids);
    opponentPulseTimeoutRef.current = setTimeout(() => {
        setOpponentPulseIds([]);
        opponentPulseTimeoutRef.current = null;
    }, 600);
  };

  const copyLink = () => {
      playSound('click');
      const url = `${window.location.origin}${window.location.pathname}?id=${gameState.roomId}`;
      navigator.clipboard.writeText(url);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2000);
  };

  const formatTime = (seconds: number) => {
      const m = Math.floor(seconds / 60);
      const s = seconds % 60;
      return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const getRuleLabel = (ruleSet: GameRule) => {
      switch (ruleSet) {
          case 'classic':
              return t.mode_classic;
          case 'battle':
              return t.mode_battle;
          case 'battle_royale':
              return t.mode_battle_royale;
          case 'math':
              return t.mode_math;
          default:
              return t.mode_classic;
      }
  };

  const openExitConfirm = () => {
      playSound('click');
      setShowExitConfirm(true);
  };

  const cancelExitConfirm = () => {
      playSound('click');
      setShowExitConfirm(false);
  };

  const confirmExitToMenu = () => {
      playSound('click');
      setShowExitConfirm(false);
      returnToMenu();
  };

  const showReturnButton = ['bot', 'solo', 'multiplayer'].includes(gameState.mode);
  const isSeriesOver = !!gameState.matchWinner;
  const isBattleRoyaleSolo = gameState.ruleSet === 'battle_royale' && gameState.mode === 'solo';
  const timeDisplay = isBattleRoyaleSolo
    ? formatTime(Math.max(0, BATTLE_ROYALE_SECONDS - timer))
    : formatTime(timer);
  const gridColumnsClass = gameState.gridSize === 6
    ? 'grid-cols-6'
    : gameState.gridSize === 5
        ? 'grid-cols-5'
        : 'grid-cols-4';

  // 0. NAME SELECT
  if (gameState.mode === 'name_select') {
      return (
        <div className="min-h-screen bg-mario-parallax animate-sky-parallax flex items-center justify-center p-4">
            <div className="nes-box bg-white p-8 text-center max-w-sm w-full border-4 border-black shadow-[8px_8px_0_rgba(0,0,0,0.5)] relative overflow-hidden">
                {/* Decorative pixel corners */}
                <div className="absolute top-0 left-0 w-4 h-4 bg-red-500"></div>
                <div className="absolute top-0 right-0 w-4 h-4 bg-red-500"></div>
                <div className="absolute bottom-0 left-0 w-4 h-4 bg-red-500"></div>
                <div className="absolute bottom-0 right-0 w-4 h-4 bg-red-500"></div>
                
                {/* Language Toggles for Name Select */}
                <div className="flex justify-center gap-4 mb-4 z-10 relative">
                    <button
                      onClick={() => setLang('pt')}
                      className={`hover:scale-110 transition-transform ${lang === 'pt' ? 'scale-110 drop-shadow-md' : 'grayscale opacity-50'}`}
                      aria-label="Portugu�s (Brasil)"
                    >
                      <img src="https://files.catbox.moe/q3m8e0.png" alt="" aria-hidden="true" className="h-7 w-7 sm:h-8 sm:w-8 object-contain" />
                    </button>
                    <button
                      onClick={() => setLang('en')}
                      className={`hover:scale-110 transition-transform ${lang === 'en' ? 'scale-110 drop-shadow-md' : 'grayscale opacity-50'}`}
                      aria-label="English (US)"
                    >
                      <img src="https://files.catbox.moe/n02y67.png" alt="" aria-hidden="true" className="h-7 w-7 sm:h-8 sm:w-8 object-contain" />
                    </button>
                </div>
<h1 className="text-lg mb-6 font-black uppercase tracking-widest text-gray-800">
                    {t.enter_name}
                </h1>
                
                <form onSubmit={handleNameSubmit} className="flex flex-col gap-6">
                    <div className="relative">
                        <input 
                            ref={nameInputRef}
                            className="w-full bg-black text-white text-center text-2xl py-4 font-mono tracking-[0.5em] border-4 border-gray-400 focus:border-yellow-400 outline-none uppercase"
                            placeholder="___"
                            maxLength={8}
                            autoFocus
                        />
                        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 text-[10px] text-gray-500 bg-white px-2">
                            {t.max_chars}
                        </div>
                    </div>

                    <button type="submit" className="bg-[#00c403] hover:bg-[#14d617] text-white py-4 font-bold tracking-wider border-4 border-black shadow-[4px_4px_0_rgba(0,0,0,0.2)] active:translate-y-1 active:shadow-none transition-all">
                        {t.ready_btn}
                    </button>
                </form>
            </div>
        </div>
      );
  }

  // 1. MENU (OPPONENT SELECT)
  if (gameState.mode === 'menu') {
      return (
        <div className="min-h-screen bg-mario-parallax animate-sky-parallax flex items-center justify-center p-4">
            <div className="relative max-w-[22rem] sm:max-w-md w-full bg-white nes-box p-5 sm:p-8 text-center animate-in zoom-in duration-300 max-h-[90vh] overflow-y-auto">
                <div className="inline-block mb-4 sm:mb-5 mt-2 sm:mt-4">
                    <div className="bg-black p-1 shadow-[6px_6px_0_black]">
                        <div className="bg-white border-2 border-black px-4 sm:px-6 py-3 sm:py-4">
                            <h1 className="relative text-2xl sm:text-5xl font-black leading-tight tracking-[0.25em] break-words">
                                <span className="absolute inset-0 translate-x-[2px] translate-y-[2px] text-black/80 select-none" aria-hidden="true">
                                    {t.title}
                                </span>
                                <span className="relative text-red-600 drop-shadow-[2px_2px_0_#000]">
                                    {t.title}
                                </span>
                            </h1>
                        </div>
                    </div>
                    <div className="mt-2 h-1.5 bg-red-600 border-2 border-black"></div>
                </div>
                <p className="text-black mb-5 sm:mb-8 text-[10px] sm:text-sm bg-yellow-200 inline-block px-2 py-1 border-2 border-black">
                    {t.player_label}: {gameState.playerName}
                </p>

                <div className="mb-5 sm:mb-6">
                    <p className="text-[10px] sm:text-xs text-black mb-2 bg-gray-100 inline-block px-2 py-1 border-2 border-black">
                        {t.select_opponent}
                    </p>
                </div>
                
                <div className="space-y-3 sm:space-y-4">
                    <button onClick={() => handleOpponentSelect('multiplayer')} className="w-full bg-[#fce300] hover:bg-[#ffe833] text-black font-bold py-3 sm:py-4 px-4 sm:px-6 text-xs sm:text-sm nes-btn flex items-center justify-center gap-2 sm:gap-3">
                        {t.opponent_person}
                    </button>
                    <button onClick={() => handleOpponentSelect('bot')} className="w-full bg-[#00c403] hover:bg-[#14d617] text-white font-bold py-3 sm:py-4 px-4 sm:px-6 text-xs sm:text-sm nes-btn flex items-center justify-center gap-2 sm:gap-3">
                        {t.opponent_cpu}
                    </button>
                    <button onClick={() => handleOpponentSelect('solo')} className="w-full bg-[#008afc] hover:bg-[#2e9fff] text-white font-bold py-3 sm:py-4 px-4 sm:px-6 text-xs sm:text-sm nes-btn flex items-center justify-center gap-2 sm:gap-3">
                        {t.opponent_solo}
                    </button>
                    <button onClick={toggleLanguage} className="w-full bg-white hover:bg-gray-100 text-black font-bold py-3 sm:py-4 px-4 sm:px-6 text-xs sm:text-sm nes-btn flex items-center justify-center gap-2 sm:gap-3">
                        {lang === 'pt' ? 'IDIOMA: PT-BR' : 'LANG: EN-US'}
                    </button>
                </div>
            </div>
        </div>
      );
  }

  // 1.2 RULE SELECT
  if (gameState.mode === 'rule_select') {
      const opponentLabel =
        pendingOpponent === 'multiplayer'
          ? t.opponent_person
          : pendingOpponent === 'bot'
              ? t.opponent_cpu
              : t.opponent_solo;
      const isSoloOpponent = pendingOpponent === 'solo';

      return (
        <div className="min-h-screen bg-mario-parallax animate-sky-parallax flex items-center justify-center p-4">
            <div className="relative max-w-[22rem] sm:max-w-md w-full bg-white nes-box p-5 sm:p-8 text-center animate-in zoom-in duration-300 max-h-[90vh] overflow-y-auto">
                <div className="inline-block mb-4 sm:mb-5 mt-2 sm:mt-4">
                    <div className="bg-black p-1 shadow-[6px_6px_0_black]">
                        <div className="bg-white border-2 border-black px-4 sm:px-6 py-3 sm:py-4">
                            <h1 className="relative text-xl sm:text-4xl font-black leading-tight tracking-[0.25em] break-words">
                                <span className="absolute inset-0 translate-x-[2px] translate-y-[2px] text-black/80 select-none" aria-hidden="true">
                                    {t.select_mode}
                                </span>
                                <span className="relative text-red-600 drop-shadow-[2px_2px_0_#000]">
                                    {t.select_mode}
                                </span>
                            </h1>
                        </div>
                    </div>
                    <div className="mt-2 h-1.5 bg-red-600 border-2 border-black"></div>
                </div>
                <p className="text-black mb-4 text-[10px] sm:text-sm bg-yellow-200 inline-block px-2 py-1 border-2 border-black">
                    {t.player_label}: {gameState.playerName}
                </p>
                <p className="text-black mb-5 text-[10px] sm:text-xs bg-gray-100 inline-block px-2 py-1 border-2 border-black">
                    {t.opponent_label}: {opponentLabel}
                </p>

                <div className="grid grid-cols-2 gap-3 mb-6">
                    <button
                      type="button"
                      onClick={() => handleRuleSelect('classic')}
                      className={`nes-btn py-3 text-[10px] sm:text-xs font-bold ${
                          gameState.ruleSet === 'classic'
                            ? 'bg-yellow-300 text-black'
                            : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {t.mode_classic}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRuleSelect('battle')}
                      className={`nes-btn py-3 text-[10px] sm:text-xs font-bold ${
                          gameState.ruleSet === 'battle'
                            ? 'bg-red-500 text-white'
                            : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {t.mode_battle}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRuleSelect('battle_royale')}
                      disabled={!isSoloOpponent}
                      className={`nes-btn py-3 text-[10px] sm:text-xs font-bold ${
                          gameState.ruleSet === 'battle_royale'
                            ? 'bg-blue-600 text-white'
                            : 'bg-gray-200 text-gray-600'
                      } ${!isSoloOpponent ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      {t.mode_battle_royale}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRuleSelect('math')}
                      className={`nes-btn py-3 text-[10px] sm:text-xs font-bold ${
                          gameState.ruleSet === 'math'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {t.mode_math}
                    </button>
                </div>

                <div className="mb-5">
                    <p className="text-[10px] sm:text-xs text-black mb-2 bg-gray-100 inline-block px-2 py-1 border-2 border-black">
                        {t.theme_label}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setGameState(prev => ({ ...prev, theme: 'classic' }))}
                          className={`nes-btn py-2 text-[10px] sm:text-xs font-bold ${
                              gameState.theme === 'classic'
                                ? 'bg-yellow-300 text-black'
                                : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {t.theme_classic}
                        </button>
                        <button
                          type="button"
                          onClick={() => setGameState(prev => ({ ...prev, theme: 'halloween' }))}
                          className={`nes-btn py-2 text-[10px] sm:text-xs font-bold ${
                              gameState.theme === 'halloween'
                                ? 'bg-purple-600 text-white'
                                : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {t.theme_halloween}
                        </button>
                    </div>
                </div>

                <div className="mb-6">
                    <p className="text-[10px] sm:text-xs text-black mb-2 bg-gray-100 inline-block px-2 py-1 border-2 border-black">
                        {t.grid_label}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => setGameState(prev => ({ ...prev, gridSize: 4 }))}
                          className={`nes-btn py-2 text-[10px] sm:text-xs font-bold ${
                              gameState.gridSize === 4
                                ? 'bg-yellow-300 text-black'
                                : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {t.grid_4}
                        </button>
                        <button
                          type="button"
                          onClick={() => setGameState(prev => ({ ...prev, gridSize: 5 }))}
                          className={`nes-btn py-2 text-[10px] sm:text-xs font-bold ${
                              gameState.gridSize === 5
                                ? 'bg-yellow-300 text-black'
                                : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {t.grid_5}
                        </button>
                        <button
                          type="button"
                          onClick={() => setGameState(prev => ({ ...prev, gridSize: 6 }))}
                          className={`nes-btn py-2 text-[10px] sm:text-xs font-bold ${
                              gameState.gridSize === 6
                                ? 'bg-yellow-300 text-black'
                                : 'bg-gray-200 text-gray-600'
                          }`}
                        >
                          {t.grid_6}
                        </button>
                    </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartMatch}
                  className="w-full nes-btn bg-[#00c403] hover:bg-[#14d617] text-white py-3 text-xs mb-3"
                >
                    {t.start_match}
                </button>

                <button
                  type="button"
                  onClick={() => {
                      playSound('click');
                      setPendingOpponent(null);
                      setPendingMultiplayerAction(null);
                      setGameState(prev => ({ ...prev, mode: 'menu' }));
                  }}
                  className="w-full nes-btn bg-gray-300 py-3 text-xs"
                >
                    {t.back}
                </button>
            </div>
        </div>
      );
  }

  // 1.3 MULTIPLAYER SELECT
  if (gameState.mode === 'multiplayer_select') {
      return (
        <div className="min-h-screen bg-mario-parallax animate-sky-parallax flex items-center justify-center p-4">
            <div className="relative max-w-[22rem] sm:max-w-md w-full bg-white nes-box p-5 sm:p-8 text-center animate-in zoom-in duration-300 max-h-[90vh] overflow-y-auto">
                <div className="inline-block mb-4 sm:mb-5 mt-2 sm:mt-4">
                    <div className="bg-black p-1 shadow-[6px_6px_0_black]">
                        <div className="bg-white border-2 border-black px-4 sm:px-6 py-3 sm:py-4">
                            <h1 className="relative text-xl sm:text-4xl font-black leading-tight tracking-[0.25em] break-words">
                                <span className="absolute inset-0 translate-x-[2px] translate-y-[2px] text-black/80 select-none" aria-hidden="true">
                                    {t.select_connection}
                                </span>
                                <span className="relative text-red-600 drop-shadow-[2px_2px_0_#000]">
                                    {t.select_connection}
                                </span>
                            </h1>
                        </div>
                    </div>
                    <div className="mt-2 h-1.5 bg-red-600 border-2 border-black"></div>
                </div>
                <p className="text-black mb-4 text-[10px] sm:text-sm bg-yellow-200 inline-block px-2 py-1 border-2 border-black">
                    {t.player_label}: {gameState.playerName}
                </p>
                <p className="text-black mb-5 text-[10px] sm:text-xs bg-gray-100 inline-block px-2 py-1 border-2 border-black">
                    {t.game_mode_label}: {getRuleLabel(gameState.ruleSet)}
                </p>

                <div className="space-y-3 sm:space-y-4 mb-6">
                    <button
                      onClick={() => {
                          playSound('click');
                          setPendingMultiplayerAction('create');
                          setGameState(prev => ({ ...prev, mode: 'rule_select' }));
                      }}
                      className="w-full bg-[#fce300] hover:bg-[#ffe833] text-black font-bold py-3 sm:py-4 px-4 sm:px-6 text-xs sm:text-sm nes-btn flex items-center justify-center gap-2 sm:gap-3"
                    >
                        {t.create_game}
                    </button>
                    <button
                      onClick={() => {
                          playSound('click');
                          setPendingMultiplayerAction('join');
                          setGameState(prev => ({...prev, mode: 'join_code' }));
                      }}
                      className="w-full bg-[#ff7b00] hover:bg-[#ff9533] text-white font-bold py-3 sm:py-4 px-4 sm:px-6 text-xs sm:text-sm nes-btn flex items-center justify-center gap-2 sm:gap-3"
                    >
                        {t.join_game}
                    </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                      playSound('click');
                      setPendingOpponent(null);
                      setPendingMultiplayerAction(null);
                      setGameState(prev => ({ ...prev, mode: 'menu' }));
                  }}
                  className="w-full nes-btn bg-gray-300 py-3 text-xs"
                >
                    {t.back}
                </button>
            </div>
        </div>
      );
  }

  // 1.5 JOIN CODE SCREEN
  if (gameState.mode === 'join_code') {
      return (
        <div className="min-h-screen bg-mario-parallax animate-sky-parallax flex items-center justify-center p-4">
            <div className="nes-box bg-white p-8 text-center max-w-sm w-full border-4 border-black shadow-[6px_6px_0_rgba(0,0,0,0.5)]">
                <h1 className="text-xl mb-4 font-bold text-black">{t.enter_code}</h1>
                <form onSubmit={handleCodeSubmit} className="flex flex-col gap-4">
                    <input 
                        ref={codeInputRef}
                        className="w-full text-center text-3xl font-mono tracking-widest border-4 border-black p-2 uppercase"
                        placeholder="_____"
                        maxLength={5}
                    />
                    <div className="flex gap-2">
                        <button type="button" onClick={() => setGameState(prev => ({...prev, mode: 'multiplayer_select'}))} className="flex-1 nes-btn bg-gray-300 py-3">
                            {t.back}
                        </button>
                        <button type="submit" className="flex-1 nes-btn bg-[#00c403] text-white py-3">
                            {t.connect}
                        </button>
                    </div>
                </form>
            </div>
        </div>
      );
  }

  // 2. LOBBY
  if (gameState.status === 'lobby' || gameState.status === 'connecting') {
    return (
      <div className="min-h-screen bg-mario-parallax animate-sky-parallax flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white nes-box p-8 text-center relative border-4 border-black shadow-[8px_8px_0_rgba(0,0,0,0.5)]">
            <h1 className="text-2xl font-black text-black mb-4">{t.lobby}</h1>
            
            {gameState.status === 'connecting' ? (
                <div className="flex flex-col items-center mt-8">
                    <div className="text-4xl animate-spin mb-4">🍄</div>
                    <p className="text-black text-xs">{t.warping}</p>
                </div>
            ) : (
                <div className="space-y-6 mt-6">
                    <div className="p-4 bg-gray-200 border-4 border-black">
                        <p className="text-[10px] text-black mb-2">{t.room_code_label}</p>
                        <div className="flex flex-col gap-2">
                            <code className="bg-white p-4 text-3xl font-bold text-black border-2 border-gray-400 break-all select-all tracking-widest">
                                {gameState.roomId || '...'}
                            </code>
                            <button onClick={copyLink} className="bg-green-500 hover:bg-green-400 w-full py-3 text-white text-xs nes-btn">
                                {copyFeedback ? t.copied : t.copy_link}
                            </button>
                        </div>
                    </div>
                    <div className="text-yellow-500 text-xs animate-pulse">
                        {t.waiting_p2}
                    </div>
                </div>
            )}

            <button type="button" onClick={returnToMenu} className="mt-6 w-full nes-btn bg-gray-300 text-black py-3 text-xs">
                {t.back}
            </button>
        </div>
      </div>
    );
  }

  // 3. GAME PLAY (40/60 SPLIT SCREEN)
  return (
    <div className={`h-[100dvh] flex flex-col relative overflow-hidden ${shake ? 'animate-shake' : ''} bg-black`}>
      {showReturnButton && (
        <button
          type="button"
          onClick={openExitConfirm}
          aria-label={t.exit_menu}
          title={t.exit_menu}
          className="absolute top-4 right-4 z-40 h-10 w-10 flex items-center justify-center rounded-full bg-black/80 text-white text-xl leading-none border-2 border-white shadow-[0_0_10px_rgba(0,0,0,0.5)] hover:bg-black"
        >
          <img src="https://files.catbox.moe/n995qs.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" />
        </button>
      )}
      
      {/* HUD (Centered at 40%) */}
      <HUD gameState={gameState} onMenu={returnToMenu} t={t} />

      {/* Red Flash */}
      <div className={`absolute inset-0 bg-red-600 z-50 pointer-events-none transition-opacity duration-100 ${flashRed ? 'opacity-50' : 'opacity-0'}`} />

      {/* Exit Confirm */}
      {showExitConfirm && (
          <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/80 p-4">
              <div className="nes-box bg-white p-6 text-center max-w-xs w-full border-4 border-black shadow-[8px_8px_0_rgba(0,0,0,0.5)]">
                  <h3 className="text-sm text-black font-black tracking-widest uppercase mb-3">{t.exit_menu}</h3>
                  <p className="text-xs text-black mb-5">{t.confirm_exit_menu}</p>
                  <div className="flex gap-3">
                      <button type="button" onClick={confirmExitToMenu} className="flex-1 nes-btn bg-red-500 text-white py-3 text-xs">
                          {t.confirm_exit_yes}
                      </button>
                      <button type="button" onClick={cancelExitConfirm} className="flex-1 nes-btn bg-gray-300 text-black py-3 text-xs">
                          {t.confirm_exit_no}
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Waiting Opponent */}
      {gameState.status === 'waiting_opponent' && (
          <div className="absolute inset-0 z-40 bg-black/80 flex items-center justify-center">
              <div className="text-center">
                  <h3 className="text-2xl text-yellow-400 mb-2 font-black">{t.course_clear}</h3>
                  <p className="text-white text-xs mb-4">{t.waiting_rival}</p>
                  <p className="text-4xl text-white">{formatTime(timer)}</p>
              </div>
          </div>
      )}

      {/* Combo Flash */}
      {comboFlash && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 pointer-events-none animate-float">
              <span className="text-4xl text-yellow-400 drop-shadow-[4px_4px_0_black]">
                  {comboFlash} {t.hit}
              </span>
          </div>
      )}

      {showPowerPanel && (
          <div className="absolute left-1/2 top-[40%] -translate-x-1/2 -translate-y-1/2 z-[55]">
              <div className="w-[86vw] max-w-[16rem] sm:max-w-[19rem]">
                  <div className="px-1 py-0.5 sm:px-1.5 sm:py-1">
                      <div className="flex items-center justify-center">
                          <div className={`grid ${showOffensePowers ? 'grid-cols-3' : 'grid-cols-1'} gap-2 justify-items-center`}>
                              {showOffensePowers && (
                                  <button
                                    type="button"
                                    onClick={activateFog}
                                    disabled={!canUsePowerUps || gameState.mana < FOG_COST || isFogBlocked}
                                    aria-label={`${t.powerup_fog} (${FOG_COST})`}
                                    title={`${t.powerup_fog} (${FOG_COST})`}
                                    className={`bg-transparent h-32 w-32 sm:h-40 sm:w-40 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${isFogBlocked ? 'ring-2 ring-white/70 rounded-full' : ''}`}
                                  >
                                    <img
                                      src="https://files.catbox.moe/vgmifr.png"
                                      alt=""
                                      aria-hidden="true"
                                      className="h-28 w-28 sm:h-32 sm:w-32 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
                                    />
                                  </button>
                              )}
                              {showOffensePowers && (
                                  <button
                                    type="button"
                                    onClick={triggerEarthquake}
                                    disabled={!canUsePowerUps || gameState.mana < QUAKE_COST}
                                    aria-label={`${t.powerup_quake} (${QUAKE_COST})`}
                                    title={`${t.powerup_quake} (${QUAKE_COST})`}
                                    className="bg-transparent h-32 w-32 sm:h-40 sm:w-40 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                                  >
                                    <img
                                      src="https://files.catbox.moe/xbawm3.png"
                                      alt=""
                                      aria-hidden="true"
                                      className="h-28 w-28 sm:h-32 sm:w-32 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
                                    />
                                  </button>
                              )}
                              <button
                                type="button"
                                onClick={activateXray}
                                disabled={!canUsePowerUps || gameState.mana < XRAY_COST || isXrayBlocked}
                                aria-label={`${t.powerup_xray} (${XRAY_COST})`}
                                title={`${t.powerup_xray} (${XRAY_COST})`}
                                className={`bg-transparent h-32 w-32 sm:h-40 sm:w-40 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed ${isXrayBlocked ? 'ring-2 ring-white/70 rounded-full' : ''} ${showOffensePowers ? '' : 'justify-self-center'}`}
                              >
                                <img
                                  src="https://files.catbox.moe/cw2847.png"
                                  alt=""
                                  aria-hidden="true"
                                  className="h-28 w-28 sm:h-32 sm:w-32 object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
                                />
                              </button>
                          </div>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* --- TOP HALF (OPPONENT / SKY) - 40% HEIGHT --- */}
      {gameState.mode === 'solo' ? (
          <div className={`h-[40vh] ${gameState.theme === 'halloween' ? 'bg-halloween-parallax animate-halloween-parallax' : 'bg-mario-parallax animate-sky-parallax'} flex flex-col items-center justify-center border-b-4 border-black relative`}>
               {gameState.theme === 'halloween' && (
                   <div className="moon-float" aria-hidden="true" />
               )}
               <div className="bg-white border-4 border-black p-4 shadow-[4px_4px_0_rgba(0,0,0,0.4)]">
                   <div className="text-4xl font-black text-black">
                       {timeDisplay}
                   </div>
                   {isBattleRoyaleSolo && (
                       <div className="mt-1 text-[10px] sm:text-xs font-bold text-black uppercase tracking-widest">
                           {t.p1_score}: {gameState.myScore}
                       </div>
                   )}
               </div>
           </div>
      ) : (
          <div className={`h-[40vh] ${gameState.theme === 'halloween' ? 'bg-halloween-parallax animate-halloween-parallax' : 'bg-mario-parallax animate-sky-parallax'} flex items-center justify-center p-2 border-b-4 border-black relative`}>
            {gameState.theme === 'halloween' && (
                <div className="moon-float" aria-hidden="true" />
            )}
            {/* Opponent Grid - Scaled to be visible and fit in 40% */}
            <div className="relative scale-75 origin-center">
                <motion.div
                  className={`relative ${isOpponentQuakeActive ? 'animate-quake' : ''}`}
                  variants={QUAKE_VARIANTS}
                  animate={isOpponentQuakeActive ? 'active' : 'idle'}
                  transition={{ duration: QUAKE_ANIM_MS / 1000, ease: 'easeInOut' }}
                >
                    <div className={`grid ${gridColumnsClass} gap-2 sm:gap-4 opacity-100 ${isOpponentFogActive ? 'blur-sm' : ''} ${isOpponentXrayActive ? 'ring-2 ring-lime-300 shadow-[0_0_12px_rgba(190,255,180,0.8)]' : ''}`}>
                        {opponentCards.map(card => (
                            <Card
                              key={`opp-${card.id}`}
                              card={card}
                              disabled={true}
                              isSmall={true}
                              gridSize={gameState.gridSize}
                              pulse={opponentPulseIds.includes(card.id)}
                            />
                        ))}
                    </div>
                    {isOpponentFogActive && (
                        <>
                            <div className="absolute inset-0 fog-overlay pointer-events-none" aria-hidden="true" />
                            <div className="absolute inset-0 fog-particles pointer-events-none" aria-hidden="true" />
                            <div className="absolute inset-0 fog-vignette pointer-events-none" aria-hidden="true" />
                        </>
                    )}
                    {isOpponentQuakeActive && (
                        <>
                            <div className="absolute inset-0 quake-dust pointer-events-none" aria-hidden="true" />
                            <div className="absolute inset-0 quake-cracks pointer-events-none" aria-hidden="true" />
                        </>
                    )}
                    <AnimatePresence>
                        {isOpponentXrayActive && (
                            <motion.div
                              key="xray-opponent"
                              className="absolute inset-0 pointer-events-none z-20"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.2 }}
                              aria-hidden="true"
                            >
                                <motion.div
                                  className="absolute inset-0"
                                  style={{ background: 'radial-gradient(circle, rgba(120,255,140,0.35) 0%, rgba(120,255,140,0.0) 60%)' }}
                                  animate={{ opacity: [0.2, 0.6, 0.2] }}
                                  transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut' }}
                                />
                                <motion.div
                                  className="absolute inset-x-0 h-10"
                                  style={{ background: 'linear-gradient(180deg, rgba(120,255,140,0.0), rgba(120,255,140,0.6), rgba(120,255,140,0.0))' }}
                                  initial={{ y: '-20%' }}
                                  animate={{ y: '120%' }}
                                  transition={{ duration: XRAY_DURATION_MS / 1000, repeat: Infinity, ease: 'linear' }}
                                />
                                <div className="absolute inset-0 xray-grid pointer-events-none" aria-hidden="true" />
                                <div className="absolute inset-0 xray-noise pointer-events-none" aria-hidden="true" />
                            </motion.div>
                        )}
                    </AnimatePresence>
                    <AnimatePresence>
                        {isOpponentQuakeActive && (
                            <motion.div
                              key="quake-opponent"
                              className="absolute inset-0 pointer-events-none z-20"
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: [0, 0.5, 0], scale: [0.9, 1.05, 1.2] }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: QUAKE_ANIM_MS / 1000, ease: 'easeOut' }}
                              style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.0) 60%)' }}
                              aria-hidden="true"
                            />
                        )}
                    </AnimatePresence>
                </motion.div>
            </div>
            {opponentPowerNotice && (
                <>
                    <div className="absolute inset-0 power-impact pointer-events-none z-20" aria-hidden="true" />
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                        <div className={`animate-power-pop px-4 py-2 border-2 border-black shadow-[4px_4px_0_rgba(0,0,0,0.4)] text-xs sm:text-sm uppercase tracking-widest ${
                            opponentPowerNotice === 'fog'
                              ? 'bg-sky-400 text-black'
                              : opponentPowerNotice === 'quake'
                                  ? 'bg-orange-500 text-white'
                                  : 'bg-lime-500 text-black'
                        }`}>
                            {opponentPowerNotice === 'fog'
                                ? t.powerup_fog
                                : opponentPowerNotice === 'quake'
                                    ? t.powerup_quake
                                    : t.powerup_xray}
                        </div>
                    </div>
                </>
            )}
            {gameState.lastWinner === 'opponent' && !gameState.matchWinner && (
                 <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-red-600 font-black text-4xl opacity-50 rotate-12 pointer-events-none drop-shadow-md z-30">
                     {t.streak}
                 </div>
            )}
          </div>
      )}

      {/* --- BOTTOM HALF (YOU / GROUND) - 60% HEIGHT --- */}
      <div
        ref={grassRef}
        className={`h-[60vh] ${gameState.theme === 'halloween' ? 'bg-halloween-ground' : 'bg-mario-grass-animated'} flex items-center justify-center p-2 relative overflow-hidden`}
      >
         {/* Grass Pattern Overlay */}
         <div className="absolute inset-0 bg-grass-texture opacity-15 pointer-events-none animate-scrolling-pattern" />
         {isFogActive && (
             <>
                 <div className="absolute inset-0 fog-overlay pointer-events-none z-20" aria-hidden="true" />
                 <div className="absolute inset-0 fog-particles pointer-events-none z-20" aria-hidden="true" />
                 <div className="absolute inset-0 fog-vignette pointer-events-none z-20" aria-hidden="true" />
             </>
         )}
         {roachSplat && (
             <div
               key={roachSplat.id}
               className="roach-splat"
               style={{ left: `${roachSplat.x}px`, top: `${roachSplat.y}px` }}
               aria-hidden="true"
             />
         )}
         {roachRun && (
             <div
               key={roachRun.id}
               className={`roach ${roachRun.direction === 'right' ? 'roach-right' : 'roach-left'} ${roachRun.dead ? 'roach-dead' : ''}`}
               style={{
                 ['--roach-scale' as any]: '0.45',
                 ['--roach-duration' as any]: `${roachRun.durationMs}ms`,
                 ['--roach-y0' as any]: `${-roachRun.lanes[0]}px`,
                 ['--roach-y1' as any]: `${-roachRun.lanes[1]}px`,
                 ['--roach-y2' as any]: `${-roachRun.lanes[2]}px`,
                 ['--roach-y3' as any]: `${-roachRun.lanes[3]}px`,
                 ['--roach-y4' as any]: `${-roachRun.lanes[4]}px`,
                 ['--roach-y5' as any]: `${-roachRun.lanes[5]}px`,
                 ['--roach-y6' as any]: `${-roachRun.lanes[6]}px`,
                 ['--roach-rot0' as any]: `${roachRun.rotations[0]}deg`,
                 ['--roach-rot1' as any]: `${roachRun.rotations[1]}deg`,
                 ['--roach-rot2' as any]: `${roachRun.rotations[2]}deg`,
                 ['--roach-rot3' as any]: `${roachRun.rotations[3]}deg`,
                 ['--roach-rot4' as any]: `${roachRun.rotations[4]}deg`,
                 ['--roach-rot5' as any]: `${roachRun.rotations[5]}deg`,
                 ['--roach-rot6' as any]: `${roachRun.rotations[6]}deg`,
               }}
               onClick={handleRoachClick}
               role="button"
               aria-label="barata"
             />
         )}
         <AnimatePresence>
             {isXrayActive && (
                 <motion.div
                   key="xray-player"
                   className="absolute inset-0 pointer-events-none z-20"
                   initial={{ opacity: 0 }}
                   animate={{ opacity: 1 }}
                   exit={{ opacity: 0 }}
                   transition={{ duration: 0.2 }}
                   aria-hidden="true"
                 >
                     <motion.div
                       className="absolute inset-0"
                       style={{ background: 'radial-gradient(circle, rgba(120,255,140,0.35) 0%, rgba(120,255,140,0.0) 60%)' }}
                       animate={{ opacity: [0.2, 0.6, 0.2] }}
                       transition={{ duration: 0.6, repeat: Infinity, ease: 'easeInOut' }}
                     />
                     <motion.div
                       className="absolute inset-x-0 h-10"
                       style={{ background: 'linear-gradient(180deg, rgba(120,255,140,0.0), rgba(120,255,140,0.6), rgba(120,255,140,0.0))' }}
                       initial={{ y: '-20%' }}
                       animate={{ y: '120%' }}
                       transition={{ duration: XRAY_DURATION_MS / 1000, repeat: Infinity, ease: 'linear' }}
                     />
                     <div className="absolute inset-0 xray-grid pointer-events-none" aria-hidden="true" />
                     <div className="absolute inset-0 xray-noise pointer-events-none" aria-hidden="true" />
                 </motion.div>
             )}
         </AnimatePresence>
         {powerNotice && (
             <>
                 <div className="absolute inset-0 power-impact pointer-events-none z-20" aria-hidden="true" />
                 <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                     <div className={`animate-power-pop px-4 py-2 border-2 border-black shadow-[4px_4px_0_rgba(0,0,0,0.4)] text-xs sm:text-sm uppercase tracking-widest ${
                         powerNotice === 'fog'
                           ? 'bg-sky-400 text-black'
                           : powerNotice === 'quake'
                               ? 'bg-orange-500 text-white'
                               : 'bg-lime-500 text-black'
                     }`}>
                         {powerNotice === 'fog'
                             ? t.powerup_fog
                             : powerNotice === 'quake'
                                 ? t.powerup_quake
                                 : t.powerup_xray}
                     </div>
                 </div>
             </>
         )}

         <motion.div
           className={`relative z-10 ${isQuakeActive ? 'animate-quake' : ''}`}
           variants={QUAKE_VARIANTS}
           animate={isQuakeActive ? 'active' : 'idle'}
           transition={{ duration: QUAKE_ANIM_MS / 1000, ease: 'easeInOut' }}
         >
             <div className={`grid ${gridColumnsClass} gap-2 sm:gap-4 transition-all duration-300 ${isFogActive ? 'blur-sm' : ''} ${isXrayActive ? 'ring-2 ring-lime-300 shadow-[0_0_12px_rgba(190,255,180,0.8)]' : ''}`}>
                 {myCards.map(card => (
                     <Card 
                        key={`my-${card.id}`} 
                        card={card} 
                        disabled={isPaused || gameState.status === 'ended' || gameState.status === 'waiting_opponent'} 
                        onClick={handleCardClick} 
                        preview={isXrayActive}
                        gridSize={gameState.gridSize}
                        pulse={matchPulseIds.includes(card.id)}
                     />
                 ))}
             </div>
             {isQuakeActive && (
                 <>
                     <div className="absolute inset-0 quake-dust pointer-events-none z-20" aria-hidden="true" />
                     <div className="absolute inset-0 quake-cracks pointer-events-none z-20" aria-hidden="true" />
                 </>
             )}
             <AnimatePresence>
                 {isQuakeActive && (
                     <motion.div
                       key="quake-player"
                       className="absolute inset-0 pointer-events-none z-20"
                       initial={{ opacity: 0, scale: 0.9 }}
                       animate={{ opacity: [0, 0.5, 0], scale: [0.9, 1.05, 1.2] }}
                       exit={{ opacity: 0 }}
                       transition={{ duration: QUAKE_ANIM_MS / 1000, ease: 'easeOut' }}
                       style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.0) 60%)' }}
                       aria-hidden="true"
                     />
                 )}
             </AnimatePresence>
         </motion.div>
         {gameState.lastWinner === 'me' && !gameState.matchWinner && (
             <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-yellow-300 font-black text-4xl opacity-50 -rotate-12 pointer-events-none drop-shadow-md z-30">
                 {t.fire}
             </div>
         )}
      </div>

      {/* --- END SCREEN --- */}
      {gameState.status === 'ended' && (
          <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-black/90 p-4 text-center">
              
              {gameState.matchWinner ? (
                  <div className="mb-8 relative animate-bounce flex flex-col items-center">
                       <div className="text-6xl mb-4">🏆</div>
                       <h2 className="text-3xl sm:text-5xl text-yellow-400 drop-shadow-[4px_4px_0_red] mb-2 font-black leading-tight">
                           {gameState.matchWinner === 'me' ? t.series_champ : t.series_lost}
                       </h2>
                       <p className="text-white text-xs uppercase tracking-widest bg-blue-600 px-2 py-1">
                           {t.first_to_3}
                       </p>
                  </div>
              ) : (
                  <div className="mb-6">
                      <h2 className="text-4xl mb-4 drop-shadow-[4px_4px_0_black]">
                          {gameState.winner === 'me' ? (
                              <span className="text-green-400">{t.victory}</span>
                          ) : gameState.mode === 'solo' ? (
                              <span className="text-blue-400">{t.finished}</span>
                          ) : (
                              <span className="text-red-500">{t.defeat}</span>
                          )}
                      </h2>
                  </div>
              )}

              {gameState.mode === 'solo' && gameState.ruleSet === 'battle_royale' && (
                  <div className="mb-6 flex flex-col items-center gap-2">
                      <div className="flex flex-col items-center gap-1">
                          <span className="text-[10px] uppercase tracking-widest text-gray-300">{t.p1_score}</span>
                          <span className="text-3xl text-white font-bold">{gameState.myScore}</span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                          <span className="text-[10px] uppercase tracking-widest text-gray-300">{t.final_time}</span>
                          <span className="text-xl text-white font-bold">{formatTime(BATTLE_ROYALE_SECONDS)}</span>
                      </div>
                  </div>
              )}

              {/* ALWAYS SHOW TIMES - IMPROVED DISPLAY */}
              {gameState.mode !== 'solo' && (
                  <div className="flex gap-4 justify-center mb-8 w-full max-w-md">
                     {/* My Time */}
                     <div className={`flex-1 flex flex-col border-4 border-white p-2 ${gameState.winner === 'me' ? 'bg-green-800' : 'bg-gray-800'}`}>
                         <span className="text-[10px] text-gray-300 mb-1 tracking-widest uppercase truncate">{gameState.playerName}</span>
                         <span className="text-2xl sm:text-3xl text-white font-bold">{formatTime(gameState.myEndTime! / 1000)}</span>
                         <span className="text-[8px] text-gray-400 uppercase mt-1">{t.final_time}</span>
                     </div>
                     
                     {/* VS Badge */}
                     <div className="flex items-center justify-center">
                         <span className="text-yellow-400 font-black italic text-xl">VS</span>
                     </div>

                     {/* Opponent Time */}
                     <div className={`flex-1 flex flex-col border-4 border-white p-2 ${gameState.winner === 'opponent' ? 'bg-red-800' : 'bg-gray-800'}`}>
                         <span className="text-[10px] text-gray-300 mb-1 tracking-widest uppercase truncate">{gameState.opponentName}</span>
                         <span className="text-2xl sm:text-3xl text-white font-bold">{formatTime(gameState.opponentEndTime! / 1000)}</span>
                         <span className="text-[8px] text-gray-400 uppercase mt-1">{t.final_time}</span>
                     </div>
                  </div>
              )}
              
                  <div className="flex flex-col gap-4 w-full max-w-xs">
                  {gameState.mode !== 'solo' ? (
                      <button 
                        onClick={handleRematchClick}
                        disabled={gameState.rematchRequestedByMe}
                        className={`py-4 px-8 text-sm nes-btn uppercase font-bold tracking-wider
                        ${gameState.rematchRequestedByMe 
                            ? 'bg-gray-500 text-gray-300' 
                            : isSeriesOver 
                                ? 'bg-orange-500 hover:bg-orange-400 text-white animate-pulse' 
                                : 'bg-yellow-400 hover:bg-yellow-300 text-black'
                        }`}
                      >
                          {gameState.rematchRequestedByMe 
                             ? (gameState.rematchRequestedByOpponent ? t.starting : t.waiting) 
                             : isSeriesOver ? t.rematch : t.next_round
                          }
                      </button>
                  ) : (
                       <button 
                        onClick={startSoloGame}
                        className="bg-white hover:bg-gray-200 text-black py-4 px-8 text-sm nes-btn"
                      >
                          {t.try_again}
                      </button>
                  )}

                  {isSeriesOver ? (
                      <button 
                        onClick={returnToMenu} 
                        className="mt-4 w-full border-2 border-white text-white text-xs uppercase tracking-widest py-3 flex items-center justify-center gap-2"
                      >
                          <img src="https://files.catbox.moe/n995qs.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" /> {t.exit_menu}
                      </button>
                  ) : (
                      <button 
                        onClick={returnToMenu} 
                        className="text-white hover:text-red-400 text-xs mt-4 flex items-center justify-center gap-2"
                      >
                          <img src="https://files.catbox.moe/n995qs.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" /> {t.exit_menu}
                      </button>
                  )}
              </div>

              {gameState.mode === 'multiplayer' && gameState.rematchRequestedByOpponent && !gameState.rematchRequestedByMe && (
                   <div className="mt-6 text-yellow-400 text-xs animate-pulse">
                       {isSeriesOver ? t.p2_wants_rematch : t.p2_wants_next_round}
                   </div>
              )}
          </div>
      )}
    </div>
  );
};

export default App;




















