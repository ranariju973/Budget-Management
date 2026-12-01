package expo.modules.finkart;

import static org.junit.Assert.*;
import org.junit.Test;

public class ShakeDetectorTest {
  @Test public void deliberatePairTriggersOnceAndRespectsCooldown() {
    ShakeDetector detector = new ShakeDetector();
    assertFalse(detector.sample(3, 1000));
    assertFalse(detector.sample(3, 1200)); // one sustained peak
    assertFalse(detector.sample(1, 1300));
    assertTrue(detector.sample(3, 1400));
    detector.cooldown(2000); // popup closed
    assertFalse(detector.sample(3, 6600));
    assertFalse(detector.sample(1, 6900));
    assertFalse(detector.sample(3, 7100));
    assertFalse(detector.sample(1, 7200));
    assertTrue(detector.sample(3, 7400));
  }

  @Test public void screenLockAndWidelySeparatedPeaksBreakThePair() {
    ShakeDetector detector = new ShakeDetector();
    assertFalse(detector.sample(3, 8000));
    detector.reset();
    assertFalse(detector.sample(3, 8150));
    assertFalse(detector.sample(1, 8200));
    assertFalse(detector.sample(3, 9200));
    assertFalse(detector.sample(1, 9300));
    assertTrue(detector.sample(3, 9550));
  }
}
