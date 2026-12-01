package expo.modules.finkart;

/** Detect two distinct acceleration peaks, measured in units of gravity. */
final class ShakeDetector {
  private long firstPeak = -1;
  private long readyAt;
  private boolean aboveThreshold;

  boolean sample(double gravity, long now) {
    if (gravity < 1.4) aboveThreshold = false;
    if (gravity <= 2.7 || aboveThreshold || now < readyAt) return false;

    aboveThreshold = true;
    long gap = now - firstPeak;
    if (firstPeak >= 0 && gap >= 100 && gap < 900) {
      cooldown(now);
      return true;
    }
    firstPeak = now;
    return false;
  }

  void reset() {
    firstPeak = -1;
    aboveThreshold = false;
  }

  void cooldown(long now) {
    reset();
    readyAt = now + 5000;
  }
}
