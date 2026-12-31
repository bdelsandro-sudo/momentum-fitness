// Personalized workout library, 4-week progressive ramp-up, shoulder prehab,
// and Garmin Venu 2 heart-rate zone utilities.

window.MOMENTUM_DATA = (() => {
  const DEFAULT_PROFILE = {
    age: 42,
    heightCm: 179,
    weightKg: 97.1,
    restingHr: 55,
    poolLengthM: 27,
    startDate: new Date().toISOString().slice(0, 10),
    hrMethod: 'hrr' // 'hrr' (Karvonen) or 'max' (% of Max HR)
  };

  // Calculate Garmin Venu 2 HR zones using Tanaka Max HR (208 - 0.7 * age)
  function calculateHrZones(profile) {
    const age = Number(profile.age) || 42;
    const rhr = Number(profile.restingHr) || 55;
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

    // Karvonen / Heart Rate Reserve (more accurate with a resting HR in the 50s)
    const calc = (pct) => Math.round(rhr + hrr * pct);
    return {
      maxHr,
      rhr,
      z1: [calc(0.50), calc(0.60)],
      z2: [calc(0.60), calc(0.70)],
      z3: [calc(0.70), calc(0.80)],
      z4: [calc(0.80), calc(0.90)]
    };
  }

  // 4-Week Ramp-Up Progression Modifiers
  const WEEK_PHASES = [
    {
      week: 1,
      name: 'Week 1: Easy Entry',
      tagline: 'Show up and finish feeling better than when you started.',
      strengthSets: 2,
      cardioMinutes: 22,
      weekendMinutes: 30,
      swimLaps: 16, // 16 * 27m = 432m
      intensityNote: 'Keep effort at 6/10. Leave 3+ reps in the tank.'
    },
    {
      week: 2,
      name: 'Week 2: Build the Groove',
      tagline: 'Consistency locks in; energy and sleep start improving.',
      strengthSets: 3,
      cardioMinutes: 26,
      weekendMinutes: 35,
      swimLaps: 20, // 20 * 27m = 540m
      intensityNote: 'Add a third set on strength. Keep cardio conversational.'
    },
    {
      week: 3,
      name: 'Week 3: Steady Momentum',
      tagline: 'Metabolic shift kicks in — great for HDL/LDL cholesterol.',
      strengthSets: 3,
      cardioMinutes: 30,
      weekendMinutes: 40,
      swimLaps: 24, // 24 * 27m = 648m
      intensityNote: 'Slightly heavier weight or +2 reps. Optional 3×1-min brisker pushes.'
    },
    {
      week: 4,
      name: 'Week 4: Consolidate & Measure',
      tagline: 'Lock in the habit and review your 1-month mood, energy & weight trend.',
      strengthSets: 3,
      cardioMinutes: 32,
      weekendMinutes: 45,
      swimLaps: 26, // 26 * 27m = 702m
      intensityNote: 'Smooth, confident pace. Log a weigh-in at the end of the week.'
    }
  ];

  // Standalone 5-Minute Shoulder Prehab (Resistance Band + Yoga Mat)
  const SHOULDER_PREHAB = {
    id: 'shoulder-prehab',
    title: '5-Min Shoulder Prehab',
    subtitle: 'Rotator cuff & scapular stability (zero overhead impingement)',
    durationMin: 5,
    garminProfile: 'Strength or Yoga',
    equipment: ['Resistance Band', 'Wall / Yoga Mat'],
    safetyNote: 'Every rep should feel like gentle muscle warmth — never sharp pinching at the front or top of the shoulder. Stop any move that feels tweaky.',
    exercises: [
      {
        name: 'Band Pull-Aparts',
        sets: 2,
        reps: '12–15 slow reps',
        restSec: 30,
        cue: 'Light band at chest height, palms up (thumbs out). Squeeze shoulder blades gently together without shrugging.'
      },
      {
        name: 'Banded External Rotations',
        sets: 2,
        reps: '12 / side',
        restSec: 30,
        cue: 'Pin elbow to your ribs (tuck a folded towel between elbow and side). Rotate forearm outward slowly, 3-second return.'
      },
      {
        name: 'Scapular Wall Slides (Forearms on Wall)',
        sets: 2,
        reps: '8–10 reps',
        restSec: 30,
        cue: 'Forearms vertical against wall, slide up only as high as completely pain-free. Focus on ribs staying down.'
      },
      {
        name: 'Face Pulls (Band Anchored to Pull-Up Bar)',
        sets: 2,
        reps: '12 reps',
        restSec: 30,
        cue: 'Pull band toward forehead with elbows slightly below shoulder height and wrists rotating back.'
      }
    ]
  };

  // Weekly Template (Mon=1 .. Sun=0 in JS Date.getDay(); we index 0=Mon .. 6=Sun)
  const WEEKLY_TEMPLATE = [
    {
      dayIndex: 0, // Monday
      dayName: 'Mon',
      fullDay: 'Monday',
      type: 'strength',
      title: 'Lower Body + Core + Shoulder Prehab',
      shortTitle: 'Lower + Core',
      benefit: 'Big leg muscles burn the most glucose & triglycerides per minute.',
      garminProfile: 'Strength',
      targetZone: 'z1-z2',
      variants: {
        gym: {
          label: 'Fitness Room',
          durationOffset: 0,
          exercises: [
            { name: 'Band Pull-Aparts + External Rotations (Warm-up)', sets: 2, reps: '12 each', restSec: 30, cue: 'Quick 3-min shoulder wake-up before lifting.' },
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
            { name: 'Band Pull-Aparts + External Rotations', sets: 2, reps: '12 each', restSec: 30, cue: 'Light band, zero shoulder pinch.' },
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
            { name: 'Band Pull-Aparts', sets: 2, reps: '12 reps', restSec: 20, cue: 'Just get the blood moving.' },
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
      benefit: 'Conversational-pace cardio is the #1 driver for raising HDL & lowering triglycerides.',
      garminProfile: 'Indoor Bike / Treadmill / Row / Pool Swim',
      targetZone: 'z2',
      variants: {
        bike: {
          label: 'Exercise Bike',
          garminProfile: 'Bike Indoor',
          exercises: [
            { name: 'Easy Spin Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Light resistance, loosen up the legs.' },
            { name: 'Steady Zone 2 Ride (Podcast / TV Friendly)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Keep HR in Zone 2. You should be able to speak full sentences.' },
            { name: 'Cool-down Spin', sets: 1, reps: '3 min', restSec: 0, cue: 'Drop resistance and let HR come down smoothly.' }
          ]
        },
        treadmill: {
          label: 'Incline Walk',
          garminProfile: 'Treadmill',
          exercises: [
            { name: 'Flat Walk Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Comfortable pace (4.5–5.0 km/h).' },
            { name: 'Incline Brisk Walk (3–6% grade)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Incline raises HR into Zone 2 without any jogging impact on joints.' },
            { name: 'Flat Cool-down Walk', sets: 1, reps: '3 min', restSec: 0, cue: '0% incline, easy breath.' }
          ]
        },
        row: {
          label: 'Rowing Machine',
          garminProfile: 'Row Indoor',
          exercises: [
            { name: 'Easy Technical Rowing Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Damper 4–5, smooth legs-back-arms sequence.' },
            { name: 'Steady Zone 2 Row (18–22 spm)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Slow recovery forward; keep shoulders relaxed and down (no shrugging).' },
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
          label: 'Low Energy (10 Min)',
          garminProfile: 'Walk',
          durationFixed: 10,
          exercises: [
            { name: '10-Min Neighborhood or Treadmill Walk', sets: 1, reps: '10 min', restSec: 0, cue: 'Put on a podcast or song playlist. Even 10 minutes improves mood and blood lipids.' }
          ]
        }
      }
    },
    {
      dayIndex: 2, // Wednesday
      dayName: 'Wed',
      fullDay: 'Wednesday',
      type: 'recovery',
      title: 'Active Recovery + Shoulder Care',
      shortTitle: 'Recovery',
      benefit: 'Recovery is when tissues adapt and energy rebounds.',
      garminProfile: 'Walk (Optional)',
      targetZone: 'z1',
      variants: {
        apartment: {
          label: 'Rest + 5m Shoulder',
          durationFixed: 10,
          exercises: [
            { name: '5-Min Band Shoulder Prehab', sets: 1, reps: '4 moves', restSec: 30, cue: 'Band pull-aparts, external rotations, wall slides, face pulls.' },
            { name: 'Optional Easy Walk', sets: 1, reps: '10–15 min', restSec: 0, cue: 'Completely optional — enjoy the break!' }
          ]
        },
        minimal: {
          label: 'Full Rest Day',
          durationFixed: 5,
          exercises: [
            { name: 'Full Rest & Hydration', sets: 1, reps: 'All day', restSec: 0, cue: 'Rest days are part of the plan. Tap complete to keep your rhythm.' }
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
      benefit: 'Pick whichever option sounds least annoying today — variety keeps adherence high and directly helps HDL/LDL cholesterol.',
      garminProfile: 'Walk / Bike / Treadmill / Row / Pool Swim',
      targetZone: 'z2',
      variants: {
        walk: {
          label: 'Neighborhood Walk',
          garminProfile: 'Walk',
          exercises: [
            { name: 'Easy Start', sets: 1, reps: '4 min', restSec: 0, cue: 'Step outside, cue up a podcast or audiobook.' },
            { name: 'Brisk Zone 2 Walk', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Walk like you are 5 minutes late for a casual coffee. Check Venu 2 HR.' },
            { name: 'Easy Stroll Home', sets: 1, reps: '3 min', restSec: 0, cue: 'Relax shoulders and enjoy the post-walk mood lift.' }
          ]
        },
        bike: {
          label: 'Exercise Bike',
          garminProfile: 'Bike Indoor',
          exercises: [
            { name: 'Easy Spin Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Light legs.' },
            { name: 'Steady Zone 2 Spin', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Keep HR steady in Zone 2 while watching a show.' },
            { name: 'Cool-down', sets: 1, reps: '3 min', restSec: 0, cue: 'Easy spin.' }
          ]
        },
        treadmill: {
          label: 'Incline Walk',
          garminProfile: 'Treadmill',
          exercises: [
            { name: 'Flat Walk Warm-up', sets: 1, reps: '4 min', restSec: 0, cue: 'Comfortable pace (4.5–5.0 km/h).' },
            { name: 'Incline Brisk Walk (3–6% grade)', sets: 1, reps: 'cardio_main', restSec: 0, cue: 'Incline raises HR into Zone 2 without jogging impact on joints.' },
            { name: 'Flat Cool-down Walk', sets: 1, reps: '3 min', restSec: 0, cue: '0% incline, easy breath.' }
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
        minimal: {
          label: 'Low Energy (10 Min)',
          garminProfile: 'Walk',
          durationFixed: 10,
          exercises: [
            { name: '10-Min Brisk Walk', sets: 1, reps: '10 min', restSec: 0, cue: 'Out 5 min, back 5 min. Done!' }
          ]
        }
      }
    },
    {
      dayIndex: 4, // Friday
      dayName: 'Fri',
      fullDay: 'Friday',
      type: 'strength',
      title: 'Upper Body (Shoulder-Safe) + Carry',
      shortTitle: 'Upper (Safe)',
      benefit: '2:1 pull-to-push ratio strengthens the upper back and protects your shoulder. Zero overhead pressing.',
      garminProfile: 'Strength',
      targetZone: 'z1-z2',
      variants: {
        gym: {
          label: 'Fitness Room',
          durationOffset: 0,
          exercises: [
            { name: 'Band External Rotations + Pull-Aparts (Warm-up)', sets: 2, reps: '12 each', restSec: 30, cue: 'Prime the rotator cuff before upper-body work.' },
            { name: 'Seated Cable Row or Chest-Supported DB Row', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Pull elbows toward hips, squeeze shoulder blades back and down.' },
            { name: 'Neutral-Grip DB Bench Press (or Machine Chest Press)', sets: 'week', reps: '10 reps', restSec: 75, cue: 'Palms facing each other, elbows at ~45° (not flared wide). Pain-free depth only.' },
            { name: 'Lat Pulldown (Neutral/Medium Grip)', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Pull to upper chest; stop if top stretch feels pinchy — switch to band rows if so.' },
            { name: 'Cable or Band Face Pulls', sets: 2, reps: '15 reps', restSec: 45, cue: 'Light weight, slow control. Gold standard for shoulder rehab.' },
            { name: 'Dumbbell Farmer’s Carry', sets: 2, reps: '30–40 sec walk', restSec: 60, cue: 'Stand tall, shoulders packed down. Great for grip, core, and posture.' }
          ]
        },
        apartment: {
          label: 'Apartment Only',
          durationOffset: -3,
          exercises: [
            { name: 'Band External Rotations + Pull-Aparts', sets: 2, reps: '12 each', restSec: 30, cue: 'Gentle rotator cuff warm-up.' },
            { name: 'Inverted Rows (Using Parallel Bars)', sets: 'week', reps: '8–12 reps', restSec: 75, cue: 'Lie under parallel bars, knees bent to make it easier, pull chest toward bars.' },
            { name: 'Incline Push-Ups (Hands on Parallel Bars)', sets: 'week', reps: '10–12 reps', restSec: 75, cue: 'Much friendlier on shoulders than floor push-ups or deep dips. Elbows at 45°.' },
            { name: 'Banded Face Pulls (Anchored to Pull-Up Bar)', sets: 2, reps: '15 reps', restSec: 45, cue: 'Thumbs point back at the finish.' },
            { name: 'Parallel Bar Support Hold (Scapular Depression)', sets: 2, reps: '20–30 sec', restSec: 45, cue: 'Straight arms on parallel bars, push shoulders DOWN away from ears. Do not dip if tweaky.' }
          ]
        },
        minimal: {
          label: 'Low Energy (10 Min)',
          durationFixed: 10,
          exercises: [
            { name: 'Band Pull-Aparts', sets: 2, reps: '15 reps', restSec: 25, cue: 'Keep it crisp and light.' },
            { name: 'Banded External Rotations', sets: 2, reps: '12 / side', restSec: 25, cue: 'Elbow pinned to ribs.' },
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

  // Resolve dynamic sets / durations for a given week (1..4)
  function resolveWorkout(dayPlan, variantKey, weekNum, poolLengthM = 27) {
    const phase = WEEK_PHASES[Math.min(Math.max(weekNum, 1), 4) - 1];
    const keys = Object.keys(dayPlan.variants);
    const chosenKey = dayPlan.variants[variantKey] ? variantKey : keys[0];
    const variant = dayPlan.variants[chosenKey];

    let estMinutes = variant.durationFixed || 28;
    if (!variant.durationFixed) {
      if (dayPlan.type === 'strength') {
        estMinutes = (phase.strengthSets === 2 ? 22 : 28) + (variant.durationOffset || 0);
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

    const exercises = variant.exercises.map((ex) => {
      let sets = ex.sets === 'week' ? phase.strengthSets : ex.sets;
      let reps = ex.reps;
      if (reps === 'cardio_main') reps = `${mainCardioMin} min`;
      if (reps === 'weekend_main') reps = `${mainWeekendMin} min`;
      if (reps === 'swim_main') reps = `${mainSwimLaps} laps (${mainSwimMeters}m)`;
      return { ...ex, sets, reps };
    });

    return {
      ...dayPlan,
      variantKey: chosenKey,
      variantLabel: variant.label,
      garminProfile: variant.garminProfile || dayPlan.garminProfile,
      isSwim: Boolean(variant.isSwim),
      estMinutes,
      totalSwimLaps: phase.swimLaps,
      totalSwimMeters: phase.swimLaps * poolLengthM,
      phase,
      exercises
    };
  }

  return {
    DEFAULT_PROFILE,
    WEEK_PHASES,
    SHOULDER_PREHAB,
    WEEKLY_TEMPLATE,
    calculateHrZones,
    resolveWorkout
  };
})();
