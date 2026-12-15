import { useState, useEffect } from 'react';
import { useGameState } from './hooks/useGameState';
import { useStats } from './hooks/useStats';
import Grid from './components/Grid';
import WinScreen from './components/WinScreen';
import HowToPlay from './components/HowToPlay';
import StatsScreen from './components/StatsScreen';
import LeaderboardPanel from './components/LeaderboardPanel';
import styles from './App.module.css';
import { GameLogo } from './components/GameLogo';
import { NoodleLogoIcon } from './components/NoodleLogo';
import { recordTodayShare, getCompletedTodayCount, buildShareAllText, copyToClipboard, TOTAL_GAMES } from './utils/shareAll';
import { toLeaderboardScore } from './utils/leaderboardScore';
import { fetchTodayBoard, findMyRow, wouldQualify } from './utils/leaderboard';
import { IconCheckmark, IconShare, IconLink, IconLeaderboard } from './components/Icons';
import { recordHistory } from './lib/history';
import { formatTime } from './utils/game';
import Presence from './components/Presence';
import { haptic } from './utils/haptics';
import BugReport from './components/BugReport';
import { withLink } from './utils/shareLink';
import { useShareAllCard } from './utils/useShareAllCard';

// Win sheet waits so the board's solve celebration plays first.
const WIN_SHEET_DELAY = 900;

const HOW_TO_PLAY_KEY = 'chain-link-how-to-play-seen';

function Logo() {
  return (
    <h1 className={styles.logo}>
      <span className={styles.logoChain}>Chain</span>
      <GameLogo />
      <span className={styles.logoLink}>Link</span>
    </h1>
  );
}

export default function App() {
  const {
    puzzle,
    gameStatus,
    path,
    attempts,
    initialized,
    dateKey,
    puzzleNumber,
    elapsedSeconds,
    timerRunning,
    ready,
    winRecorded,
    markWinRecorded,
    submitPath,
    resetPath,
    setPath,
    generateShareText,
  } = useGameState();

  const { stats, recordGame } = useStats();

  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [winDismissed, setWinDismissed] = useState(false);
  const [checkLeaderboard, setCheckLeaderboard] = useState(false);
  const [shareAllCount, setShareAllCount] = useState(0);
  const [shareAllCopied, setShareAllCopied] = useState(false);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    try {
      if (!localStorage.getItem(HOW_TO_PLAY_KEY)) setShowHowToPlay(true);
    } catch {}
  }, []);

  const dismissHowToPlay = () => {
    setShowHowToPlay(false);
    try { localStorage.setItem(HOW_TO_PLAY_KEY, '1'); } catch {}
  };

  // A new day starts with the win screen allowed to show again.
  useEffect(() => { setWinDismissed(false); }, [dateKey]);

  // Once per day's win: stats, share-all entry, profile history, and a
  // leaderboard check. winRecorded is saved, so a reload doesn't repeat it.
  useEffect(() => {
    if (!ready || gameStatus !== 'won' || winRecorded) return;
    recordGame(dateKey, elapsedSeconds);
    recordTodayShare('chainlink', dateKey, generateShareText());
    recordHistory('chain-link', 'won', toLeaderboardScore(elapsedSeconds).scoreDisplay);
    haptic('success');
    setCheckLeaderboard(true);
    markWinRecorded();
  }, [ready, gameStatus, winRecorded]);

  // Auto-opens the leaderboard (initials prompt included) a beat after
  // a qualifying win, instead of making the player click "today's
  // leaderboard" to find out they made the cut.
  useEffect(() => {
    if (!checkLeaderboard) return;
    const t = setTimeout(() => {
      setCheckLeaderboard(false);
      const pending = toLeaderboardScore(elapsedSeconds);
      fetchTodayBoard('chain-link', dateKey).then((board) => {
        if (!board.config) return;
        if (findMyRow('chain-link', board.rows)) return;
        if (wouldQualify(pending.score, board.rows, board.config)) {
          setShowLeaderboard(true);
        }
      });
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkLeaderboard]);

  useEffect(() => {
    setShareAllCount(getCompletedTodayCount(dateKey));
  }, [gameStatus, dateKey]);

  const shareAllCard = useShareAllCard(dateKey, shareAllCount);
  const handleShareAll = async () => {
    if (await shareAllCard.share()) return;
    const text = buildShareAllText(dateKey);
    if (!text) return;
    if (navigator.share) {
      try { await navigator.share({ text: withLink(text) }); return; } catch {}
    }
    await copyToClipboard(text);
    setShareAllCopied(true);
    setTimeout(() => setShareAllCopied(false), 2500);
  };

  const footer = (
    <footer className={styles.footer}>
      <a href="https://noodlegames.co" target="_blank" rel="noopener noreferrer" className={styles.footerLogo}>
        <NoodleLogoIcon size={18} /> NoodleGames
      </a>
      {shareAllCount > 0 && (
        <button
          className={`${styles.footerShareAll} ${shareAllCopied ? styles.copied : ''}`}
          onClick={handleShareAll}
        >
          {shareAllCopied
            ? <><IconCheckmark size={13} /> Copied</>
            : <><IconShare size={13} /> Share all completed ({shareAllCount}/{TOTAL_GAMES})</>}
        </button>
      )}
      <BugReport game="Chain Link" />
      <a href="https://noodlegames.co/privacy" target="_blank" rel="noopener noreferrer" className={styles.footerPrivacy}>Privacy Policy</a>
      <span className={styles.footerCopy}>© {currentYear} NoodleGames.co</span>
    </footer>
  );

  if (!initialized) return null;

  if (!puzzle) {
    return (
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.headerLeft}><Logo /></div>
        </header>
        <div className={styles.noPuzzle}>
          <span className={styles.noPuzzleEmoji}><IconLink size={44} /></span>
          <p>No puzzle for today yet.</p>
          <p className={styles.muted}>Check back tomorrow!</p>
        </div>
        {footer}
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <Logo />
          {puzzleNumber && <span className={styles.puzzleNumber}>#{puzzleNumber}</span>}
        </div>
        <div className={styles.headerRight}>
          <button className={styles.iconButton} onClick={() => setShowLeaderboard(true)} aria-label="Leaderboard">
            <IconLeaderboard size={20} />
          </button>
          <button className={styles.iconButton} onClick={() => setShowStats(true)} aria-label="Statistics">
            <svg className={styles.statsIcon} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M4 20H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <rect x="6" y="11" width="2.8" height="7" rx="1" fill="currentColor" />
              <rect x="10.6" y="7" width="2.8" height="11" rx="1" fill="currentColor" opacity="0.9" />
              <rect x="15.2" y="4" width="2.8" height="14" rx="1" fill="currentColor" opacity="0.8" />
            </svg>
          </button>
          <button className={styles.iconButton} onClick={() => setShowHowToPlay(true)} aria-label="How to play">?</button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.statusBar}>
          <div className={styles.timerBlock}>
            <span className={styles.timerLabel}>Time</span>
            <span className={`${styles.timerValue} ${!timerRunning && gameStatus === 'playing' ? styles.timerPaused : ''}`}>
              {formatTime(elapsedSeconds)}
            </span>
          </div>
          <div className={styles.tryBlock}>
            <span className={styles.tryLabel}>Try</span>
            <span className={styles.tryValue}>#{attempts + (gameStatus === 'playing' ? 1 : 0)}</span>
          </div>
          <div className={styles.attemptDots}>
            {Array.from({ length: Math.max(attempts, 0) }).map((_, i) => (
              <span key={i} className={styles.attemptDot} />
            ))}
          </div>
        </div>

        <Grid
          puzzle={puzzle}
          path={path}
          gameStatus={gameStatus}
          onPathChange={setPath}
          onSubmit={submitPath}
          onReset={resetPath}
        />

        {gameStatus === 'playing' && (
          <p className={styles.hint}>
            Drag from <span className={styles.hintStart}>START</span> to <span className={styles.hintEnd}>END</span>, each step makes a compound word
          </p>
        )}
      </main>

      <Presence show={gameStatus === 'won' && !winDismissed} delay={WIN_SHEET_DELAY}>{() => (
        <WinScreen
          attempts={attempts}
          elapsedSeconds={elapsedSeconds}
          puzzleNumber={puzzleNumber}
          generateShareText={generateShareText}
          stats={stats}
          onDismiss={() => setWinDismissed(true)}
          onViewLeaderboard={() => setShowLeaderboard(true)}
        />
      )}</Presence>

      <Presence show={showHowToPlay}>{() => <HowToPlay onClose={dismissHowToPlay} />}</Presence>
      <Presence show={showStats}>{() => <StatsScreen stats={stats} onClose={() => setShowStats(false)} />}</Presence>
      <Presence show={showLeaderboard}>{() => (
        <LeaderboardPanel
          dateKey={dateKey}
          pendingScore={gameStatus === 'won' ? toLeaderboardScore(elapsedSeconds) : null}
          onClose={() => setShowLeaderboard(false)}
        />
      )}</Presence>

      {footer}
    </div>
  );
}
