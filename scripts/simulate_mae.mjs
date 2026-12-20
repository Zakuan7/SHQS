// Run with: node scripts/simulate_mae.mjs
// Benchmarks Static Baseline vs. Naive Rolling Avg vs. SHQS Stage-Level Fluid EWMA + Residual Time

function seededRandom(seed) {
  let s = seed % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Right-skewed Log-Normal service duration generator (minutes)
function sampleLogNormal(rand, meanMins, stdMins) {
  const variance = stdMins * stdMins;
  const mu = Math.log((meanMins * meanMins) / Math.sqrt(variance + meanMins * meanMins));
  const sigma = Math.sqrt(Math.log(1 + variance / (meanMins * meanMins)));
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return Math.max(3.0, Math.exp(mu + sigma * z));
}

function runScenario(name, followUpRatio, seed = 42) {
  const rand = seededRandom(seed);
  const numRooms = 2;
  const totalPatients = 60;
  const alpha = 0.30;
  const coldStartPrior = 15.0; // 15 mins default slot prior

  // Generate 60 patients across 15-min appointment blocks (t = 0 to 225 mins)
  const patients = [];
  for (let i = 0; i < totalPatients; i++) {
    const slotTime = Math.floor(i / 4) * 15;
    // Inject Stress Event 1: Morning Early-Arrival Surge (patients 20..34 arrive 45 mins early)
    const arrivalTime = i >= 20 && i < 35 ? Math.max(0, slotTime - 45) : Math.max(0, slotTime - 15);
    const isComplex = rand() > followUpRatio;
    // Inject Stress Event 2: Emergency priority case at patient #25
    const isEmergency = i === 25;
    // Inject Stress Event 3: 5-Consecutive No-Show Avalanche at patients #36..#40
    const isNoShow = i >= 36 && i <= 40;
    // Inject Stress Event 4: 2 missed patients re-enter within 15-min grace window (Priority-2)
    const isGraceReentry = i === 37 || i === 39;

    const serviceDuration = isEmergency
      ? 28.0
      : isComplex
      ? sampleLogNormal(rand, 25.0, 8.0)
      : sampleLogNormal(rand, 12.0, 3.5);

    patients.push({
      id: i + 1,
      slotTime,
      arrivalTime,
      isEmergency,
      isNoShow,
      isGraceReentry,
      serviceDuration,
      actualWait: 0,
      predStatic: 0,
      predNaiveRolling: 0,
      predShqsEwma: 0,
    });
  }

  let roomFreeAt = Array.from({ length: numRooms }, () => 0);
  let roomStartAt = Array.from({ length: numRooms }, () => 0);
  let roomEstDur = Array.from({ length: numRooms }, () => coldStartPrior);
  let ewmaService = coldStartPrior;
  const completedHistory = [];

  // Process queue in Scheduled-Slot Priority Order (matching SHQS Option B rule)
  const activeQueue = [...patients].sort((a, b) => {
    if (a.isEmergency !== b.isEmergency) return a.isEmergency ? -1 : 1;
    if (a.slotTime !== b.slotTime) return a.slotTime - b.slotTime;
    return a.arrivalTime - b.arrivalTime;
  });

  for (let idx = 0; idx < activeQueue.length; idx++) {
    const p = activeQueue[idx];
    const checkInTime = Math.max(p.arrivalTime, p.slotTime - 60); // Hard 1-hr gate

    // Count active non-no-show patients ahead at checkInTime
    const aheadCount = activeQueue
      .slice(0, idx)
      .filter((prev) => !prev.isNoShow && prev.actualStart > checkInTime).length;

    // 1. Static Baseline (fixed 15 min * ahead / rooms)
    p.predStatic = (aheadCount / numRooms) * coldStartPrior;

    // 2. Naive Rolling Average (last 5 completions, no residual room deduction)
    const recent5 = completedHistory.slice(-5);
    const naiveAvg = recent5.length > 0 ? recent5.reduce((a, b) => a + b, 0) / recent5.length : coldStartPrior;
    p.predNaiveRolling = (aheadCount / numRooms) * naiveAvg;

    // 3. SHQS Stanford Fluid EWMA + Elapsed-Time Residual Service Deduction
    const residuals = roomFreeAt.map((_, r) => {
      const elapsed = Math.max(0, checkInTime - roomStartAt[r]);
      return Math.max(0, roomEstDur[r] - elapsed);
    });
    const minResidual = Math.min(...residuals);
    p.predShqsEwma = minResidual + (aheadCount / numRooms) * ewmaService;

    if (p.isNoShow && !p.isGraceReentry) {
      // Skipped turn: strictly excluded from EWMA service rate updates
      p.actualStart = checkInTime;
      continue;
    }

    // Assign earliest available consultation room
    const earliestRoom = roomFreeAt[0] <= roomFreeAt[1] ? 0 : 1;
    const effectiveArrival = p.isGraceReentry ? checkInTime + 10 : checkInTime;
    const startTime = Math.max(effectiveArrival, roomFreeAt[earliestRoom]);
    p.actualStart = startTime;
    p.actualWait = Math.max(0, startTime - effectiveArrival);

    roomStartAt[earliestRoom] = startTime;
    roomFreeAt[earliestRoom] = startTime + p.serviceDuration;
    roomEstDur[earliestRoom] = ewmaService;

    // Update rolling EWMA upon valid completion
    completedHistory.push(p.serviceDuration);
    ewmaService = alpha * p.serviceDuration + (1 - alpha) * ewmaService;
  }

  const served = activeQueue.filter((p) => !p.isNoShow || p.isGraceReentry);
  const mae = (fn) =>
    (served.reduce((sum, p) => sum + Math.abs(fn(p) - p.actualWait), 0) / served.length).toFixed(2);

  return {
    Scenario: name,
    Served_Patients: served.length,
    Static_MAE_Mins: mae((p) => p.predStatic),
    Naive_Rolling_MAE_Mins: mae((p) => p.predNaiveRolling),
    SHQS_Fluid_EWMA_MAE_Mins: mae((p) => p.predShqsEwma),
  };
}

console.table([
  runScenario('Scenario A: Follow-Up Heavy (80/20)', 0.80, 101),
  runScenario('Scenario B: Balanced Mix (50/50)', 0.50, 202),
  runScenario('Scenario C: Complex Heavy (20/80)', 0.20, 303),
]);
