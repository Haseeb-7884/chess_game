// The network guard. Game moves never depend on media, but a weak link should not make the call fall over either, so
// the guard trades picture for stability in small steps and only climbs back when the link has been good for a while:
//
//   normal (320x240, 15 fps)  -->  low (240x180, 10 fps)  -->  off (audio only)  -->  reactions only (transport lost)
//
// Hysteresis: it takes a few seconds of poor quality to step down, and a calm period to step back up. If a step back
// up fails again soon after (a flaky link), the calm period doubles each time, up to a minute, so the picture does
// not flap.
import type { Bars, NetQuality, VideoTier } from './types';

export function barsFor(q: NetQuality): Bars | null {
  switch (q) {
    case 'excellent':
      return 3;
    case 'good':
      return 2;
    case 'poor':
      return 1;
    case 'lost':
      return 0;
    default:
      return null; // unknown: keep what we show
  }
}

const ORDER: VideoTier[] = ['normal', 'low', 'off'];
const worse = (a: VideoTier, b: VideoTier): VideoTier => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

export type GovernorOptions = {
  /** Poor quality for this long: normal -> low. */
  poorToLowMs: number;
  /** Still poor this long after stepping down to low: low -> off. */
  poorToOffMs: number;
  /** Lost this long: straight to off. */
  lostToOffMs: number;
  /** Good (or better) for this long: step one tier back up. */
  recoverMs: number;
  maxRecoverMs: number;
  /** Step-downs inside this window lengthen the recovery wait. */
  flapWindowMs: number;
};

export const DEFAULT_GOVERNOR: GovernorOptions = {
  poorToLowMs: 4000,
  poorToOffMs: 8000,
  lostToOffMs: 2500,
  recoverMs: 15000,
  maxRecoverMs: 60000,
  flapWindowMs: 120000,
};

export class QualityGovernor {
  private tier: VideoTier = 'normal';
  private ceiling: VideoTier = 'normal';
  private badSince: number | null = null;
  private goodSince: number | null = null;
  private lastStepUpAt: number | null = null;
  private flaps: number[] = [];

  constructor(private opts: GovernorOptions = DEFAULT_GOVERNOR) {}

  /** The most we may send regardless of the network (battery saver, "data saver"). */
  setCeiling(c: VideoTier): void {
    this.ceiling = c;
  }

  reset(): void {
    this.tier = 'normal';
    this.badSince = null;
    this.goodSince = null;
    this.lastStepUpAt = null;
    this.flaps = [];
  }

  /** The tier we should be sending at right now. */
  current(): VideoTier {
    return worse(this.tier, this.ceiling);
  }

  private recoverWait(now: number): number {
    this.flaps = this.flaps.filter((t) => now - t < this.opts.flapWindowMs);
    return Math.min(this.opts.maxRecoverMs, this.opts.recoverMs * 2 ** this.flaps.length);
  }

  private stepDown(to: VideoTier, now: number): void {
    // Stepping down soon after we climbed back up means the climb was premature: wait longer next time.
    if (this.lastStepUpAt !== null && now - this.lastStepUpAt < this.opts.flapWindowMs) this.flaps.push(now);
    this.tier = to;
    this.badSince = now; // the next step down needs its own stretch of bad quality
  }

  /** Feed one quality report; returns the tier to use. */
  feed(q: NetQuality, now: number): VideoTier {
    if (q === 'unknown') return this.current();

    if (q === 'poor' || q === 'lost') {
      this.goodSince = null;
      if (this.badSince === null) this.badSince = now;
      const bad = now - this.badSince;
      if (q === 'lost' && this.tier !== 'off' && bad >= this.opts.lostToOffMs) this.stepDown('off', now);
      else if (this.tier === 'normal' && bad >= this.opts.poorToLowMs) this.stepDown('low', now);
      else if (this.tier === 'low' && bad >= this.opts.poorToOffMs) this.stepDown('off', now);
    } else {
      this.badSince = null;
      if (this.tier !== 'normal') {
        if (this.goodSince === null) this.goodSince = now;
        if (now - this.goodSince >= this.recoverWait(now)) {
          this.tier = this.tier === 'off' ? 'low' : 'normal';
          this.lastStepUpAt = now;
          this.goodSince = now; // the next step up needs its own calm stretch
        }
      } else {
        this.goodSince = null;
      }
    }
    return this.current();
  }
}

/** Reconnect delay: 1 s, 2 s, 4 s ... capped at 30 s, with +/-25% jitter so two phones do not retry in lockstep. */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const base = Math.min(30000, 1000 * 2 ** Math.max(0, attempt - 1));
  return Math.round(base * (0.75 + random() * 0.5));
}
