// Personalized workout library, 4-week progressive ramp-up, shoulder prehab,
// and Garmin Venu 2 heart-rate zone utilities.

window.MOMENTUM_DATA = (() => {
  const DEFAULT_PROFILE = {
    age: 42,
    heightCm: 179,
    weightKg: 97.1,
    restingHr: 54,
    poolLengthM: 27,
    startDate: new Date().toISOString().slice(0, 10),
    hrMethod: 'hrr' // 'hrr' (Karvonen) or 'max' (% of Max HR)
  };

  // Calculate Garmin Venu 2 HR zones using Tanaka Max HR (208 - 0.7 * age)
  function calculateHrZones(profile) {
    const age = Number(profile.age) || 42;
    const rhr = Number(profile.restingHr) || 54;
    const maxHr = Math.round(208 - 0.7 * age);
    const hrr = maxHr - rhr;

    if (profile.hrMethod === 'max') {
      return {
        maxHr,
        rhr,
        z1: [Math.round(maxHr * 0.50), Math.round(maxHr * 0.60)],
        z2: [Math.round(maxHr * 0.60), Math.round(maxHr * 0.70)],
        z3: [Math.round(maxHr * 0.70), Math.round(maxHr * 0.80)],
        z4: [Math.round(maxHr * 0.80), Math.round(maxHr * 0.90)]
      };
    }

    // Calibrated Karvonen HR Reserve (Zone 2 = 55–66% HRR -> ~123–136 bpm at RHR 54)
    const calc = (pct) => Math.round(rhr + hrr * pct);
    return {
      maxHr,
      rhr,
      z1: [calc(0.40), calc(0.54)],
      z2: [calc(0.55), calc(0.66)],
      z3: [calc(0.67), calc(0.78)],
      z4: [calc(0.79), calc(0.90)]
    };
  }

  // Multi-Month Progression Engine (Month 1 -> Month 2 -> Month 3+ with smart deloads)
  // Plus adaptive `fitnessLevel` (-1..+5) adjusted automatically from Effort (RPE) check-ins.
  const MONTH_BLOCKS = [
    {
      month: 1,
      title: 'Month 1: Foundation & Habit',
      summary: 'Build consistency, hit true Zone 2 (123–136 bpm), protect your shoulder, and kickstart HDL/LDL improvements.',
      weeks: [
        { weekInMonth: 1, name: 'M1 · Week 1: Strong Start', tagline: '30 min steady Zone 2 cardio & 2 strength sets — build the rhythm.', strengthSets: 2, cardioMinutes: 30, weekendMinutes: 38, swimLaps: 20, intervalCue: null, intensityNote: 'Aim for 123–136 bpm on cardio using incline, bike, row, or mountain climb.' },
        { weekInMonth: 2, name: 'M1 · Week 2: Build the Groove', tagline: 'Consistency locks in; energy and sleep start improving.', strengthSets: 3, cardioMinutes: 32, weekendMinutes: 42, swimLaps: 24, intervalCue: null, intensityNote: 'Add a third set on strength. Hold steady Zone 2 on cardio.' },
        { weekInMonth: 3, name: 'M1 · Week 3: Steady Momentum', tagline: 'Metabolic shift kicks in — great for HDL/LDL cholesterol.', strengthSets: 3, cardioMinutes: 34, weekendMinutes: 46, swimLaps: 26, intervalCue: 'Optional: add 3×1-min Zone 3 pushes mid-session.', intensityNote: 'Slightly heavier weight or +2 reps. Optional brisk pushes.' },
        { weekInMonth: 4, name: 'M1 · Week 4: Consolidate & Measure', tagline: 'Lock in Month 1 and review your mood, energy & weight trend.', strengthSets: 3, cardioMinutes: 35, weekendMinutes: 50, swimLaps: 28, intervalCue: null, intensityNote: 'Smooth, confident pace. Log a weigh-in at the end of the week.' }
      ]
    },
    {
      month: 2,
      title: 'Month 2: Aerobic & Strength Build',
      summary: 'Longer Zone 2 sessions (36–42 min), introductory Zone 3/4 intervals on Tuesdays, and progressive strength loads.',
      weeks: [
        { weekInMonth: 1, name: 'M2 · Week 1: Aerobic Step-Up', tagline: 'Step into Month 2 with longer steady cardio and progressive weights.', strengthSets: 3, cardioMinutes: 36, weekendMinutes: 50, swimLaps: 28, intervalCue: 'Tuesday upgrade: include 4×90-sec Zone 3 brisk intervals (2 min easy between).', intensityNote: 'Aim to add +2 reps or +2 kg on lifts where last time felt smooth.' },
        { weekInMonth: 2, name: 'M2 · Week 2: Engine Builder', tagline: 'Higher calorie burn per session with the same low joint stress.', strengthSets: 3, cardioMinutes: 38, weekendMinutes: 55, swimLaps: 30, intervalCue: 'Tuesday upgrade: 4×2-min Zone 3–4 intervals (2 min easy between).', intensityNote: 'Keep Thursday pure Zone 2 so recovery stays effortless.' },
        { weekInMonth: 3, name: 'M2 · Week 3: Peak Build', tagline: 'Strongest week of Month 2 — push slightly on lifts and hills.', strengthSets: 3, cardioMinutes: 42, weekendMinutes: 60, swimLaps: 34, intervalCue: 'Tuesday upgrade: 5×2-min Zone 3–4 intervals (2 min easy between).', intensityNote: 'Challenge yourself on compound lifts while keeping shoulder 100% pain-free.' },
        { weekInMonth: 4, name: 'M2 · Week 4: Smart Deload', tagline: 'Planned lighter week so joints, shoulder, and energy rebound stronger.', strengthSets: 2, cardioMinutes: 30, weekendMinutes: 40, swimLaps: 22, intervalCue: null, isDeload: true, intensityNote: 'Deload week: drop 1 set and keep cardio easy Zone 2.' }
      ]
    },
    {
      month: 3,
      title: 'Month 3+: Performance & Longevity',
      summary: 'Sustained fat loss, VO2 max intervals (Norwegian-style), 3–4 strength sets, and automatic deloads every 4th week.',
      weeks: [
        { weekInMonth: 1, name: 'M3+ · Week 1: Strong Base', tagline: 'Longer aerobic engine + 3–4 sets on primary lifts.', strengthSets: 3, cardioMinutes: 40, weekendMinutes: 55, swimLaps: 32, intervalCue: 'Tuesday intervals: 4×3-min Zone 3–4 (2 min easy between).', intensityNote: 'Beat your last logged weight or reps on at least 2 exercises.' },
        { weekInMonth: 2, name: 'M3+ · Week 2: VO2 & Strength Push', tagline: 'Time-efficient high-ROI intervals + progressive strength.', strengthSets: 4, cardioMinutes: 44, weekendMinutes: 60, swimLaps: 34, intervalCue: 'Tuesday intervals: 4×3-min Zone 4 (3 min easy between).', intensityNote: '4 sets on main lifts. Use rest timer so form stays crisp.' },
        { weekInMonth: 3, name: 'M3+ · Week 3: Peak Challenge', tagline: 'Peak week before deload — test your mountain stairs or road bike.', strengthSets: 4, cardioMinutes: 48, weekendMinutes: 65, swimLaps: 38, intervalCue: 'Tuesday intervals: 4×4-min Zone 4 (3 min easy between — gold-standard VO2 max).', intensityNote: 'Strongest week of the cycle. Shoulder safety always comes first.' },
        { weekInMonth: 4, name: 'M3+ · Week 4: Smart Deload', tagline: 'Recover, absorb gains, and prepare for the next progression cycle.', strengthSets: 2, cardioMinutes: 32, weekendMinutes: 42, swimLaps: 24, intervalCue: null, isDeload: true, intensityNote: 'Deload week: easy movement, great sleep, log weight & labs.' }
      ]
    }
  ];

  // Keep WEEK_PHASES alias for Month 1 quick reference
  const WEEK_PHASES = MONTH_BLOCKS[0].weeks.map((w, i) => ({ ...w, week: i + 1 }));

  function getProgramPhase(totalWeeksElapsed, fitnessLevel = 0) {
    const safeWeeks = Math.max(0, Number(totalWeeksElapsed) || 0);
    const monthNum = Math.floor(safeWeeks / 4) + 1;
    const weekInMonth = (safeWeeks % 4) + 1; // 1..4
    const blockIdx = Math.min(monthNum - 1, MONTH_BLOCKS.length - 1);
    const block = MONTH_BLOCKS[blockIdx];
    const base = block.weeks[weekInMonth - 1];
    const lvl = Math.max(-1, Math.min(5, Number(fitnessLevel) || 0));

    // Apply adaptive level scaling (gentler during deload weeks)
    const scale = base.isDeload ? 0.5 : 1;
    const cardioMinutes = Math.max(16, Math.round(base.cardioMinutes + lvl * 4 * scale));
    const weekendMinutes = Math.max(20, Math.round(base.weekendMinutes + lvl * 5 * scale));
    const swimLaps = Math.max(10, Math.round(base.swimLaps + lvl * 4 * scale));
    let strengthSets = base.strengthSets;
    if (!base.isDeload && lvl >= 2) strengthSets = Math.min(4, strengthSets + 1);
    if (lvl <= -1) strengthSets = Math.max(2, strengthSets - 1);

    const displayMonth = monthNum;
    const name = monthNum > 3
      ? `M${displayMonth} · Week ${weekInMonth}: ${base.name.split(': ')[1]}`
      : base.name;

    return {
      ...base,
      name,
      month: displayMonth,
      week: weekInMonth,
      blockTitle: monthNum > 3 ? `Month ${displayMonth}: Performance & Longevity` : block.title,
      fitnessLevel: lvl,
      strengthSets,
      cardioMinutes,
      weekendMinutes,
      swimLaps
    };
  }

  // 3-Phase Long-Term Shoulder Rehab Progression (Month 1 -> Month 2 -> Month 3+)
  // Designed for old overhead-press impingement: zero vertical overhead pressing until Phase 3 angled bridge.
  const SHOULDER_PHASES = [
    {
      phase: 1,
      name: 'Phase 1: Calm & Activate',
      monthLabel: 'Month 1 (Weeks 1–4)',
      goal: 'Wake up the rotator cuff & lower traps below shoulder height with zero pinching.',
      durationMin: 6,
      safetyNote: 'Every rep must feel like gentle muscle warmth — never sharp pinching at the front/top of the shoulder.',
      exercises: [
        { name: 'Banded External Rotations (Elbow Pinned)', sets: 2, reps: '12–15 / side', restSec: 30, cue: 'Tuck a folded towel between elbow and ribs. Rotate forearm outward slowly, 3-sec return.' },
        { name: 'Band Pull-Aparts (Palms Up)', sets: 2, reps: '15 slow reps', restSec: 30, cue: 'Light band at chest height, thumbs pointing out. Squeeze shoulder blades down and back.' },
        { name: 'Scapular Wall Slides (Pain-Free Range)', sets: 2, reps: '8–10 reps', restSec: 30, cue: 'Forearms vertical on wall; slide up ONLY as high as 100% pain-free. Keep ribs down.' }
      ]
    },
    {
      phase: 2,
      name: 'Phase 2: Scapular Control & Strength',
      monthLabel: 'Month 2 (Weeks 5–8)',
      goal: 'Build serratus anterior, mid/lower trap, and rotator cuff tendon capacity through mid-range.',
      durationMin: 8,
      safetyNote: 'Advance here once Phase 1 feels consistently pain-free. Drop back to Phase 1 anytime if tweaky.',
      exercises: [
        { name: 'Banded Face Pulls + External Rotation', sets: 3, reps: '12–15 reps', restSec: 30, cue: 'Anchor band to pull-up bar. Pull toward forehead while rotating thumbs backward.' },
        { name: 'Banded Wall Slides (Band Around Wrists)', sets: 2, reps: '10 slow reps', restSec: 30, cue: 'Gentle outward tension on light band as forearms slide up wall. Stop before any pinch.' },
        { name: 'Side-Lying External Rotation (Light DB 1–3 kg or Band)', sets: 2, reps: '12 / side', restSec: 30, cue: 'Lie on yoga mat, top elbow pinned to ribs. Slow 3-sec lowering.' },
        { name: 'Prone Y-T-W Raises (Yoga Mat, No Weight)', sets: 2, reps: '6 each letter', restSec: 30, cue: 'Lie face down, thumbs up, small controlled lifts — focus on upper back, not neck.' }
      ]
    },
    {
      phase: 3,
      name: 'Phase 3: Overhead Tolerance & Bulletproofing',
      monthLabel: 'Month 3+ (Weeks 9+)',
      goal: 'Safely rebuild upward rotation and angled pressing strength without returning to impingement.',
      durationMin: 9,
      safetyNote: 'Only perform 90/90 rotations and angled pressing if 100% pain-free. Still avoid heavy strict barbell military press.',
      exercises: [
        { name: '90/90 Banded External Rotations', sets: 2, reps: '12 / side', restSec: 30, cue: 'Elbow lifted to shoulder height, rotate forearm up smoothly. If pinchy, keep elbow pinned to ribs.' },
        { name: 'Half-Kneeling Landmine or 45° Neutral DB Press (Light)', sets: 2, reps: '10 / side', restSec: 45, cue: 'Press at a 45° forward angle (never straight vertical). Best bridge back to overhead strength.' },
        { name: 'Bottoms-Up Light Carry (or High-Tension Face Pulls)', sets: 2, reps: '30 sec / side', restSec: 30, cue: 'Light dumbbell/KB held at shoulder height with elbow tucked; forces deep rotator cuff stability.' },
        { name: 'Active Scapular Pull-Up Hangs (Feet Assisted if Needed)', sets: 2, reps: '8–10 reps', restSec: 30, cue: 'Hang from pull-up bar with straight arms, pull shoulder blades DOWN away from ears, pause 2 sec.' }
      ]
    }
  ];

  // Keep SHOULDER_PREHAB pointing to Phase 1 for backwards compatibility
  const SHOULDER_PREHAB = {
    id: 'shoulder-prehab',
    title: 'Shoulder Rehab Program',
    subtitle: '3-Phase progressive rotator cuff & scapular plan',
    durationMin: 6,
    garminProfile: 'Strength or Yoga',
    equipment: ['Resistance Band', 'Wall / Yoga Mat', 'Pull-Up Bar'],
    safetyNote: SHOULDER_PHASES[0].safetyNote,
    exercises: SHOULDER_PHASES[0].exercises
  };

  function getShoulderPhase(phaseNum = 1) {
    const idx = Math.max(0, Math.min(SHOULDER_PHASES.length - 1, (Number(phaseNum) || 1) - 1));
    return SHOULDER_PHASES[idx];
  }

  // Weekly Template (Mon=1 .. Sun=0 in JS Date.getDay(); we index 0=Mon .. 6=Sun)
  const WEEKLY_TEMPLATE = [
    {
      dayIndex: 0, // Monday
      dayName: 'Mon',
      fullDay: 'Monday',
      type: 'strength',
      includesShoulderRehab: true,
      title: 'Lower Body + Core + Shoulder Rehab',
      shortTitle: 'Lower + Shoulder',
      benefit: 'Big leg muscles burn the most glucose & triglycerides, paired with your progressive Shoulder Rehab block (1 of 3/wk).',
      garminProfile: 'Strength',
      targetZone: 'z1-z2',
      variants: {
        gym: {
          label: 'Fitness Room',
          durationOffset: 0,
          exercises: [
            { name: 'Goblet Squat or Leg Press', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Controlled 2-sec lower, drive through mid-foot.' },
            { name: 'Dumbbell Romanian Deadlift (RDL)', sets: 'week', reps: '10 reps', restSec: 75, cue: 'Soft knees, hinge hips back until hamstrings stretch; flat back.' },
            { name: 'Seated Leg Curl or Step-Ups', sets: 'week', reps: '10 / leg', restSec: 60, cue: 'Steady pace, knee tracks over middle toes.' },
            { name: 'Dead Bug (on Mat)', sets: 2, reps: '8 / side', restSec: 45, cue: 'Keep lower back gently pressed into the floor.' }
          ]
        },
        apartment: {
          label: 'Apartment Only',
          durationOffset: -3,
          exercises: [
            { name: 'Bodyweight or Banded Squats', sets: 'week', reps: '12–15 reps', restSec: 60, cue: 'Sit back as if tapping a chair, stand tall.' },
            { name: 'Banded Good Mornings / Hip Hinges', sets: 'week', reps: '12 reps', restSec: 60, cue: 'Stand on band, hinge at hips with a flat back.' },
            { name: 'Reverse Lunges (Hold Parallel Bars for Balance)', sets: 'week', reps: '8–10 / leg', restSec: 60, cue: 'Use parallel bars for light support if needed.' },
            { name: 'Dead Bug or Forearm Plank (Yoga Mat)', sets: 2, reps: '30–40 sec', restSec: 45, cue: 'Breathe steadily, brace abs.' }
          ]
        },
        minimal: {
          label: 'Low Energy (10 Min)',
          durationFixed: 10,
          exercises: [
            { name: 'Bodyweight Squats', sets: 2, reps: '12 reps', restSec: 45, cue: 'Smooth and easy.' },
            { name: 'Glute Bridges (Yoga Mat)', sets: 2, reps: '12 reps', restSec: 40, cue: 'Squeeze glutes at the top for 1 second.' },
            { name: 'Brisk 3-Min Walk Around Apartment/Hall', sets: 1, reps: '3 min', restSec: 0, cue: 'Done! Streak protected.' }
          ]
        }
      }
    },
    {
      dayIndex: 1, // Tuesday
      dayName: 'Tue',
      fullDay: 'Tuesday',
      type: 'cardio',
      title: 'Zone 2 Cardio: Cholesterol Crusher',
      shortTitle: 'Zone 2 Cardio',
      benefit: 'Continuous resistance or steep incline gets your HR cleanly into Zone 2 (123–136 bpm) — the #1 driver for raising HDL & lowering triglycerides.',
      garminProfile: 'Treadmill / Bike Indoor / Row / Pool Swim',
      targetZone: 'z2',
      variants: {
        treadmill: {
          label: 'Steep Incline Walk',
          garminProfile: 'Treadmill',
          exercises: [
            { name: 'Warm-up Walk (2% incline)', sets: 1, reps: '4 min', restSec: 0, cue: 'Comfortable pace (4.5–5.0 km/h).' },
            { name: 'Steep Incline Walk (6–10% grade)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Adjust incline (6–10%) until Venu 2 sits steadily at 123–136 bpm. Zero running impact!' },
            { name: 'Flat Cool-down Walk', sets: 1, reps: '3 min', restSec: 0, cue: '0% incline, easy breath.' }
          ]
        },
        bike: {
          label: 'Exercise Bike',
          garminProfile: 'Bike Indoor',
          exercises: [
            { name: 'Easy Spin Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Light resistance, 75–85 rpm.' },
            { name: 'Steady Zone 2 Ride (Podcast / TV Friendly)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Dial resistance up until HR settles at 123–136 bpm. You should still speak in sentences.' },
            { name: 'Cool-down Spin', sets: 1, reps: '3 min', restSec: 0, cue: 'Drop resistance and let HR come down smoothly.' }
          ]
        },
        row: {
          label: 'Rowing Machine',
          garminProfile: 'Row Indoor',
          exercises: [
            { name: 'Easy Technical Rowing Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Damper 4–5, smooth legs-back-arms sequence.' },
            { name: 'Steady Zone 2 Row (18–22 spm)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Drive firmly with the legs; keep shoulders relaxed and down (no shrugging).' },
            { name: 'Easy Cool-down', sets: 1, reps: '3 min', restSec: 0, cue: 'Very light strokes.' }
          ]
        },
        swim: {
          label: '27m Pool Swim',
          garminProfile: 'Pool Swim (Set Pool: 27m)',
          isSwim: true,
          exercises: [
            { name: 'Easy Warm-up Laps (Breaststroke or Freestyle)', sets: 1, reps: '4 laps (108m)', restSec: 30, cue: 'Set Garmin Venu 2 Pool Size to Custom 27m! Skip freestyle if shoulder feels pinchy — breaststroke/kickboard are great.' },
            { name: 'Steady Easy Laps (Rest 20–30s every 2–4 laps)', sets: 1, reps: 'swim_main', restSec: 30, cue: 'Zero rush. Swimming is super kind to joints and great for energy.' },
            { name: 'Easy Cool-down Laps', sets: 1, reps: '2 laps (54m)', restSec: 0, cue: 'Relaxed glide.' }
          ]
        },
        minimal: {
          label: 'Low Energy (12 Min)',
          garminProfile: 'Treadmill / Walk',
          durationFixed: 12,
          exercises: [
            { name: '12-Min Incline Walk or Brisk Walk', sets: 1, reps: '12 min', restSec: 0, cue: 'Put on a podcast. Even 12 minutes protects the habit and lifts mood.' }
          ]
        }
      }
    },
    {
      dayIndex: 2, // Wednesday
      dayName: 'Wed',
      fullDay: 'Wednesday',
      type: 'recovery',
      includesShoulderRehab: true,
      title: 'Shoulder Rehab + Active Recovery',
      shortTitle: 'Shoulder Rehab',
      benefit: 'Dedicated mid-week Shoulder Rehab session (2 of 3/wk) so your shoulder heals consistently while legs recover.',
      garminProfile: 'Strength / Yoga (Optional Walk)',
      targetZone: 'z1',
      variants: {
        apartment: {
          label: 'Shoulder Rehab (8m)',
          durationFixed: 10,
          exercises: [
            { name: 'Optional Easy Walk (10–15 min)', sets: 1, reps: '10–15 min', restSec: 0, cue: 'Completely optional — your Shoulder Rehab block above is today’s main win!' }
          ]
        },
        minimal: {
          label: 'Quick Shoulder Only (5m)',
          durationFixed: 6,
          exercises: [
            { name: 'Hydrate & Rest After Shoulder Rehab', sets: 1, reps: 'Rest', restSec: 0, cue: 'Check off your Shoulder Rehab moves above and enjoy the recovery day.' }
          ]
        }
      }
    },
    {
      dayIndex: 3, // Thursday
      dayName: 'Thu',
      fullDay: 'Thursday',
      type: 'cardio',
      title: 'Zone 2 Cardio: Mood & Energy Boost',
      shortTitle: 'Zone 2 Mix',
      benefit: 'Pick whichever continuous-load option sounds best today — incline, bike, mountain stairs, row, swim, or weighted ruck.',
      garminProfile: 'Treadmill / Bike / Hike / Row / Swim / Walk',
      targetZone: 'z2',
      variants: {
        treadmill: {
          label: 'Steep Incline Walk',
          garminProfile: 'Treadmill',
          exercises: [
            { name: 'Warm-up Walk (2% incline)', sets: 1, reps: '4 min', restSec: 0, cue: 'Comfortable pace (4.5–5.0 km/h).' },
            { name: 'Steep Incline Walk (6–10% grade)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Raise incline until Venu 2 sits smoothly at 123–136 bpm — easiest way to hit Zone 2 with zero running impact.' },
            { name: 'Flat Cool-down Walk', sets: 1, reps: '3 min', restSec: 0, cue: '0% incline, easy breath.' }
          ]
        },
        bike: {
          label: 'Exercise Bike',
          garminProfile: 'Bike Indoor',
          exercises: [
            { name: 'Easy Spin Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Light legs, 75–85 rpm.' },
            { name: 'Steady Zone 2 Spin', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Keep HR steady at 123–136 bpm while watching a show or listening to a podcast.' },
            { name: 'Cool-down', sets: 1, reps: '3 min', restSec: 0, cue: 'Easy spin.' }
          ]
        },
        mountain: {
          label: 'Mountain Climb',
          garminProfile: 'Hike',
          exercises: [
            { name: 'Approach Walk Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Easy pace to the base of the climb.' },
            { name: 'Continuous Mountain Paved/Stair Climb', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Continuous elevation gets HR right into 123–136 bpm naturally.' },
            { name: 'Easy Descent Cool-down', sets: 1, reps: '5 min', restSec: 0, cue: 'Short steps downhill to protect knees.' }
          ]
        },
        row: {
          label: 'Rowing Machine',
          garminProfile: 'Row Indoor',
          exercises: [
            { name: 'Easy Technical Rowing Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Damper 4–5, smooth legs-back-arms sequence.' },
            { name: 'Steady Zone 2 Row (18–22 spm)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Slow recovery forward; keep shoulders relaxed and down.' },
            { name: 'Easy Cool-down', sets: 1, reps: '3 min', restSec: 0, cue: 'Very light strokes.' }
          ]
        },
        swim: {
          label: '27m Pool Swim',
          garminProfile: 'Pool Swim (Set Pool: 27m)',
          isSwim: true,
          exercises: [
            { name: 'Easy Warm-up Laps', sets: 1, reps: '4 laps (108m)', restSec: 30, cue: 'Use breaststroke or easy backstroke if overhead reach feels tight.' },
            { name: 'Steady Easy Laps', sets: 1, reps: 'swim_main', restSec: 30, cue: 'Rest 20–30 sec at the wall whenever needed.' },
            { name: 'Easy Cool-down', sets: 1, reps: '2 laps (54m)', restSec: 0, cue: 'Smooth finish.' }
          ]
        },
        walk: {
          label: 'Ruck / Walk-Jog',
          garminProfile: 'Walk',
          exercises: [
            { name: 'Easy Start', sets: 1, reps: '4 min', restSec: 0, cue: 'Wear a snug 5–8 kg backpack (ruck) OR plan gentle walk-jog intervals.' },
            { name: 'Weighted Ruck OR 3 min Walk / 45 sec Easy Jog', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Flat walking alone keeps your HR ~108 bpm; adding a 5–8 kg pack or repeating 3 min brisk walk / 45 sec slow jog lifts HR into Zone 2.' },
            { name: 'Easy Stroll Home', sets: 1, reps: '3 min', restSec: 0, cue: 'Relax shoulders and enjoy the mood lift.' }
          ]
        },
        minimal: {
          label: 'Low Energy (12 Min)',
          garminProfile: 'Walk',
          durationFixed: 12,
          exercises: [
            { name: '12-Min Brisk Walk or Easy Spin', sets: 1, reps: '12 min', restSec: 0, cue: 'Out 6 min, back 6 min. Done!' }
          ]
        }
      }
    },
    {
      dayIndex: 4, // Friday
      dayName: 'Fri',
      fullDay: 'Friday',
      type: 'strength',
      includesShoulderRehab: true,
      title: 'Upper Body (Shoulder-Safe) + Shoulder Rehab',
      shortTitle: 'Upper + Shoulder',
      benefit: 'Progressive Shoulder Rehab block (3 of 3/wk) + 2:1 pull-to-push upper body strength. Zero strict overhead pressing.',
      garminProfile: 'Strength',
      targetZone: 'z1-z2',
      variants: {
        gym: {
          label: 'Fitness Room',
          durationOffset: 0,
          exercises: [
            { name: 'Seated Cable Row or Chest-Supported DB Row', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Pull elbows toward hips, squeeze shoulder blades back and down.' },
            { name: 'Neutral-Grip DB Bench Press (or Machine Chest Press)', sets: 'week', reps: '10 reps', restSec: 75, cue: 'Palms facing each other, elbows at ~45° (not flared wide). Pain-free depth only.' },
            { name: 'Lat Pulldown (Neutral/Medium Grip)', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Pull to upper chest; stop if top stretch feels pinchy — switch to band rows if so.' },
            { name: 'Dumbbell Farmer’s Carry', sets: 2, reps: '30–40 sec walk', restSec: 60, cue: 'Stand tall, shoulders packed down. Great for grip, core, and posture.' }
          ]
        },
        apartment: {
          label: 'Apartment Only',
          durationOffset: -3,
          exercises: [
            { name: 'Inverted Rows (Using Parallel Bars)', sets: 'week', reps: '8–12 reps', restSec: 75, cue: 'Lie under parallel bars, knees bent to make it easier, pull chest toward bars.' },
            { name: 'Incline Push-Ups (Hands on Parallel Bars)', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Much friendlier on shoulders than floor push-ups or deep dips. Elbows at 45°.' },
            { name: 'Parallel Bar Support Hold (Scapular Depression)', sets: 2, reps: '20–30 sec', restSec: 45, cue: 'Straight arms on parallel bars, push shoulders DOWN away from ears. Do not dip if tweaky.' }
          ]
        },
        minimal: {
          label: 'Low Energy (10 Min)',
          durationFixed: 10,
          exercises: [
            { name: 'Incline Push-Ups (Parallel Bars or Counter)', sets: 2, reps: '10 reps', restSec: 45, cue: 'Smooth and pain-free.' },
            { name: 'Banded Seated Rows', sets: 2, reps: '12 reps', restSec: 45, cue: 'Loop band around feet, sit tall, row to ribs.' }
          ]
        }
      }
    },
    {
      dayIndex: 5, // Saturday
      dayName: 'Sat',
      fullDay: 'Saturday',
      type: 'outdoor',
      title: 'Weekend Outdoor Adventure',
      shortTitle: 'Outdoor / Hike',
      benefit: 'Sunlight + nature + low-intensity movement = huge mood & calorie win that doesn’t feel like a gym chore.',
      garminProfile: 'Hike / Bike / Walk',
      targetZone: 'z2',
      variants: {
        hike: {
          label: 'Mountain Hike',
          garminProfile: 'Hike',
          exercises: [
            { name: 'Paved Road Warm-up Walk', sets: 1, reps: '5 min', restSec: 0, cue: 'Start easy on the paved mountain approach.' },
            { name: 'Steady Mountain Climb (Paved or Stairs)', sets: 1, reps: 'weekend_main', restSec: 0, cue: 'Slow down on stairs to keep HR near Zone 2–3. Pause for views whenever you want!' },
            { name: 'Controlled Descent & Cool-down', sets: 1, reps: '5–10 min', restSec: 0, cue: 'Short steps downhill to protect knees.' }
          ]
        },
        roadbike: {
          label: 'Road Bike Ride',
          garminProfile: 'Bike',
          exercises: [
            { name: 'Easy Spin Out', sets: 1, reps: '5 min', restSec: 0, cue: 'Spin an easy gear to warm up knees.' },
            { name: 'Steady Scenic Road Ride', sets: 1, reps: 'weekend_main', restSec: 0, cue: 'Stay relaxed on the handlebars (soft elbows so shoulders stay happy).' },
            { name: 'Easy Spin Home', sets: 1, reps: '5 min', restSec: 0, cue: 'Smooth cool-down.' }
          ]
        },
        swim: {
          label: '27m Pool Swim',
          garminProfile: 'Pool Swim (Set Pool: 27m)',
          isSwim: true,
          exercises: [
            { name: 'Relaxed Warm-up', sets: 1, reps: '4 laps (108m)', restSec: 30, cue: 'Easy pace.' },
            { name: 'Weekend Steady Laps', sets: 1, reps: 'swim_main', restSec: 30, cue: 'Mix strokes to keep shoulders fresh.' },
            { name: 'Easy Cool-down', sets: 1, reps: '2 laps (54m)', restSec: 0, cue: 'Nice work!' }
          ]
        },
        minimal: {
          label: 'Low Energy (15 Min)',
          garminProfile: 'Walk',
          durationFixed: 15,
          exercises: [
            { name: '15-Min Coffee / Neighborhood Walk', sets: 1, reps: '15 min', restSec: 0, cue: 'Get outside, grab a coffee or fresh air, and call it a win.' }
          ]
        }
      }
    },
    {
      dayIndex: 6, // Sunday
      dayName: 'Sun',
      fullDay: 'Sunday',
      type: 'recovery',
      title: 'Full Rest & Weekly Reset',
      shortTitle: 'Rest Day',
      benefit: 'Zero guilt rest day. Optional 5-min shoulder mobility if you feel like it.',
      garminProfile: 'Rest',
      targetZone: 'z1',
      variants: {
        minimal: {
          label: 'Full Rest',
          durationFixed: 5,
          exercises: [
            { name: 'Rest, Sleep & Weekly Check-in', sets: 1, reps: '2 min', restSec: 0, cue: 'Glance at your Progress tab. Celebrate showing up this week!' }
          ]
        },
        apartment: {
          label: 'Optional 5m Shoulder',
          durationFixed: 5,
          exercises: [
            { name: '5-Min Band Shoulder Prehab', sets: 1, reps: '4 moves', restSec: 30, cue: 'Light band pull-aparts, external rotations, wall slides.' }
          ]
        }
      }
    }
  ];

  // Time-efficient 3–4 min general warm-ups for strength days
  const STRENGTH_WARMUPS = {
    lower: [
      {
        name: 'Easy Pulse Raiser (Bike, Treadmill, or Brisk March)',
        sets: 1,
        reps: '3 min',
        restSec: 0,
        isWarmup: true,
        cue: 'Light effort just to warm up knees, hips, and raise heart rate slightly.'
      },
      {
        name: 'Lower-Body Mobility + Ramp-Up',
        sets: 1,
        reps: '10 half-squats + 10 hip hinges',
        restSec: 0,
        isWarmup: true,
        cue: 'Slow, smooth range of motion. Do 1 light warm-up set of your first lift before working sets.'
      }
    ],
    upper: [
      {
        name: 'Easy Pulse Raiser (Row, Bike, or Brisk Walk)',
        sets: 1,
        reps: '3 min',
        restSec: 0,
        isWarmup: true,
        cue: 'Gentle 3-min blood-flow warm-up before shoulder rehab and upper-body lifting.'
      },
      {
        name: 'Thoracic & Scapular Prep',
        sets: 1,
        reps: '10 shoulder rolls + 8 chest openers',
        restSec: 0,
        isWarmup: true,
        cue: 'Loosen upper back and ribcage. Your Shoulder Rehab block right below finishes your rotator cuff warm-up!'
      }
    ]
  };

  // Resolve dynamic sets / durations for a given elapsed week, adaptive fitnessLevel, and shoulderPhase (1..3)
  function resolveWorkout(dayPlan, variantKey, totalWeeksElapsed, poolLengthM = 27, fitnessLevel = 0, shoulderPhaseNum = null) {
    const phase = getProgramPhase(totalWeeksElapsed, fitnessLevel);
    const keys = Object.keys(dayPlan.variants);
    const chosenKey = dayPlan.variants[variantKey] ? variantKey : keys[0];
    const variant = dayPlan.variants[chosenKey];
    const resolvedShoulderPhase = getShoulderPhase(shoulderPhaseNum || Math.min(3, phase.month));

    let estMinutes = variant.durationFixed || 28;
    if (!variant.durationFixed) {
      if (dayPlan.type === 'strength') {
        const baseMin = phase.strengthSets === 2 ? 28 : phase.strengthSets === 3 ? 34 : 39;
        estMinutes = baseMin + (variant.durationOffset || 0);
      } else if (dayPlan.type === 'cardio') {
        estMinutes = phase.cardioMinutes;
      } else if (dayPlan.type === 'outdoor') {
        estMinutes = phase.weekendMinutes;
      }
    }

    const mainCardioMin = Math.max(10, phase.cardioMinutes - 7);
    const mainWeekendMin = Math.max(15, phase.weekendMinutes - 10);
    const mainSwimLaps = Math.max(8, phase.swimLaps - 6);
    const mainSwimMeters = mainSwimLaps * poolLengthM;

    const baseExercises = variant.exercises.map((ex) => {
      let sets = ex.sets === 'week' ? phase.strengthSets : ex.sets;
      let reps = ex.reps;
      if (reps === 'cardio_main') reps = `${mainCardioMin} min`;
      if (reps === 'weekend_main') reps = `${mainWeekendMin} min`;
      if (reps === 'swim_main') reps = `${mainSwimLaps} laps (${mainSwimMeters}m)`;
      return { ...ex, sets, reps };
    });

    // Inject 3–4 min general warm-up on standard Strength days (skip on Low Energy minimal mode)
    const warmupExercises = (dayPlan.type === 'strength' && chosenKey !== 'minimal')
      ? (dayPlan.dayIndex === 0 ? STRENGTH_WARMUPS.lower : STRENGTH_WARMUPS.upper)
      : [];

    // Inject progressive Shoulder Rehab block automatically on Mon, Wed, Fri
    const rehabExercises = dayPlan.includesShoulderRehab
      ? resolvedShoulderPhase.exercises.map((ex) => ({ ...ex, isShoulderRehab: true }))
      : [];
    const exercises = [...warmupExercises, ...rehabExercises, ...baseExercises];

    // Show interval upgrade banner on Tuesday cardio (dayIndex 1) when active & not minimal
    const intervalBanner = (dayPlan.dayIndex === 1 && chosenKey !== 'minimal' && phase.intervalCue)
      ? phase.intervalCue
      : null;

    return {
      ...dayPlan,
      variantKey: chosenKey,
      variantLabel: variant.label,
      garminProfile: variant.garminProfile || dayPlan.garminProfile,
      isSwim: Boolean(variant.isSwim),
      estMinutes,
      totalSwimLaps: phase.swimLaps,
      totalSwimMeters: phase.swimLaps * poolLengthM,
      intervalBanner,
      shoulderPhase: resolvedShoulderPhase,
      phase,
      exercises
    };
  }

  return {
    DEFAULT_PROFILE,
    MONTH_BLOCKS,
    WEEK_PHASES,
    SHOULDER_PHASES,
    SHOULDER_PREHAB,
    WEEKLY_TEMPLATE,
    calculateHrZones,
    getProgramPhase,
    getShoulderPhase,
    resolveWorkout
  };
})();
