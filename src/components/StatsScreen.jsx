import { IconClose } from './Icons';
import { formatTime, formatDuration } from '../utils/game';
import styles from './StatsScreen.module.css';

export default function StatsScreen({ stats, onClose }) {
  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Statistics</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>

        <div className={styles.statsGrid}>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{stats.gamesPlayed}</span>
            <span className={styles.statLabel}>Played</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{formatDuration(stats.totalTime)}</span>
            <span className={styles.statLabel}>Time played</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{stats.currentStreak}</span>
            <span className={styles.statLabel}>Streak</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{stats.maxStreak}</span>
            <span className={styles.statLabel}>Best streak</span>
          </div>
        </div>

        <div className={styles.timeStats}>
          <div className={styles.timeItem}>
            <span className={styles.timeLabel}>Best time</span>
            <span className={styles.timeValue}>{formatTime(stats.bestTime)}</span>
          </div>
          <div className={styles.timeDivider} />
          <div className={styles.timeItem}>
            <span className={styles.timeLabel}>Avg time</span>
            <span className={styles.timeValue}>
              {stats.gamesPlayed > 0 ? formatTime(Math.round(stats.totalTime / stats.gamesPlayed)) : '--:--'}
            </span>
          </div>
        </div>

        <button className={styles.doneButton} onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
