import React, { useState } from 'react';
import { Search, ChevronDown, ChevronRight, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ScrollableCapsules } from '../ui/ScrollableCapsules';
import { cn } from '../../lib/utils';

interface FAQItem {
  question: string;
  beginnerAnswer: string;
  technicalAnswer: string;
  keywords?: string[];
}

interface FAQCategory {
  name: string;
  items: FAQItem[];
}

const FAQ_DATA: FAQCategory[] = [
  {
    name: 'Velo Coach',
    items: [
      {
        question: 'How do I configure Velo Coach?',
        beginnerAnswer: 'Open Settings > Intelligence, select a provider and enter its model identifier and session authentication key if required. Then open Velo Coach from the header.',
        technicalAnswer: 'Cloud provider destinations are fixed; local model servers must use a loopback HTTP(S) origin. Model identifiers and provider prompts persist, but new authentication keys are held only in memory. Direct browser authentication is restricted to the personal loopback web application and is not production-grade secret storage. Provider interoperability remains subject to qualification.',
        keywords: ['coach', 'provider', 'prompt', 'authentication']
      },
      {
        question: 'What information is sent to Velo Coach?',
        beginnerAnswer: 'Nothing is sent automatically. Select the data categories you want to include, review the request and explicitly send it.',
        technicalAnswer: 'The outbound preview shows the destination and exact JSON payload, including prior conversation messages and selected qualified cycling summaries. Authentication headers are not displayed. Raw telemetry, GPS and wellness records are excluded. Providers may retain submitted information or charge for requests, including requests forwarded by local model servers.',
        keywords: ['privacy', 'context', 'review', 'data']
      }
    ]
  },
  {
    name: "Cycling Glossary: Basics",
    items: [
      {
        question: "What are Watts (W)?",
        beginnerAnswer: "Think of Watts as how hard you are pushing the pedals right now. It is your immediate 'energy output'—the intensity of your effort.",
        technicalAnswer: "Watts (W) are units measurement within the International System of Units (SI), representing the rate of energy expenditure (1 Joule per second). In cycling, it is calculated as Torque (how hard you push) × Cadence (how fast you spin).",
        keywords: ["power", "effort", "pushing", "intensity"]
      },
      {
        question: "What are Kilojoules (KJ)?",
        beginnerAnswer: "This is the total 'gas' you burned during the ride. It is the total amount of work you did. Due to human body inefficiency, it's roughly equal to the calories you burned.",
        technicalAnswer: "Kilojoules (KJ) represent mechanical work performed. Since the human body is roughly 20-25% efficient at converting energy to mechanical work, 1 KJ of work on the bike is approximately 1 Kcal of metabolic energy burned.",
        keywords: ["work", "calories", "energy", "burned", "gas"]
      },
      {
        question: "What does Ascent mean?",
        beginnerAnswer: "The total height you climbed, like walking up a giant set of stairs over the course of the whole ride.",
        technicalAnswer: "Total Ascent (Cumulative Elevation Gain) is the sum of every upward vertical gain in meters. It is distinct from 'Elevation' (your current height above sea level).",
        keywords: ["climbing", "uphill", "height", "stairs", "elevation"]
      },
      {
        question: "What is Heart Rate (HR)?",
        beginnerAnswer: "How fast your heart is beating in Beats Per Minute (BPM). It tells you how hard your internal 'engine' is working to keep up with your effort.",
        technicalAnswer: "Heart Rate (measured in Beats Per Minute) is a physiological response to exercise intensity. It is affected by stroke volume, oxygen demand, temperature, and fatigue.",
        keywords: ["pulse", "bpm", "engine", "cardio", "effort"]
      },
      {
        question: "What is Cadence (Revolutions Per Minute - RPM)?",
        beginnerAnswer: "How fast your legs are spinning the pedals. Like the 'revolutions' in a car engine.",
        technicalAnswer: "Cadence is the number of full revolutions of the crank per minute. Higher cadences (85-95) generally shift the load to the cardiovascular system, while lower cadences (60-70) put more strain on the muscular system.",
        keywords: ["spinning", "pedaling", "legs", "fast", "rpm"]
      }
    ]
  },
  {
    name: "Performance Modeling",
    items: [
      {
        question: "What is Critical Power (CP)?",
        beginnerAnswer: "Think of this as your personal speed limit for long efforts. It's the hardest you can push for about 45-60 minutes without blowing up.",
        technicalAnswer: "Critical Power (CP) represents the highest power output that can be maintained for a quasi-steady state without exhaustion. We calculate it using the 2-parameter linear model: Work = CP × t + W', where 'Work' is the total anaerobic work performed and 't' is time. It is the asymptote of the power-duration relationship.",
        keywords: ["fitness", "ftp", "limit", "threshold", "exhaustion", "calculation", "formula", "model"]
      },
      {
        question: "What does W' Balance represent?",
        beginnerAnswer: "This is your anaerobic 'battery'. It drops when you go really hard (above your speed limit/CP) and recharges when you back off.",
        technicalAnswer: "W' (pronounced 'W-prime') represents the finite amount of work that can be performed above Critical Power. W' Balance is a dynamic model (integrating discharge and recovery) of your remaining anaerobic capacity.",
        keywords: ["battery", "anaerobic", "matchbook", "capacity", "sprint"]
      },
      {
        question: "What is xPower?",
        beginnerAnswer: "A way of measuring how hard the ride 'felt'. It gives more credit for hard sprints than for coasting, which captures the physical cost better than a simple average.",
        technicalAnswer: "xPower (developed by Dr. Philip Skiba) accounts for the metabolic cost of highly variable efforts. It applies a 25-second Exponentially Weighted Moving Average (EWMA) raised to the 4th power to reflect the non-linear metabolic cost of high-intensity efforts.",
        keywords: ["xpower", "actual cost", "effort", "physiological cost"]
      },
      {
        question: "What is Relative Intensity (RI)?",
        beginnerAnswer: "RI is a scale of 0 to 1.0 (or higher) that tells you how hard your ride was compared to your absolute speed limit. 1.0 means you were riding at your limit (Critical Power).",
        technicalAnswer: "Relative Intensity (RI) is the ratio of xPower to Critical Power (CP). Formula: RI = xPower / CP. It is a dimensionless number representing the intensity of an effort relative to the athlete's physiological steady-state threshold.",
        keywords: ["ri", "intensity", "relative", "hard", "threshold"]
      },
      {
        question: "What is Efficiency Factor (EF)?",
        beginnerAnswer: "EF is a measure of your 'aerobic engine' efficiency. It tells you how much power you produce for every heartbeat. As you get fitter, your EF will go up because you can produce more power with less effort from your heart.",
        technicalAnswer: "Efficiency Factor (EF) is the ratio of xPower to physiological input (Average Heart Rate). EF = xPower ÷ Avg HR. It quantifies aerobic efficiency; mitochondrial improvements and increased stroke volume lead to higher EF values over time on standardized efforts.",
        keywords: ["ef", "efficiency", "aerobic", "engine", "heart rate", "power"]
      },
      {
        question: "What is BikeScore™?",
        beginnerAnswer: "A single number that tells you how stressful your ride was. A bigger number means you need more rest!",
        technicalAnswer: "BikeScore™ is a training load metric that combines duration, intensity (Relative Intensity), and xPower to quantify total physiological stress. 100 points represents roughly 1 hour of maximal effort.",
        keywords: ["stress", "load", "score", "recovery", "training stress"]
      }
    ]
  },
  {
    name: "Training Load & Progress",
    items: [
      {
        question: "What is Fitness (LTS)?",
        beginnerAnswer: "Your long-term 'base'. It represents how much training you've done over the last 6 weeks. Higher fitness means you can handle harder rides.",
        technicalAnswer: "Long Term Stress (LTS) is an exponentially weighted moving average of your daily BikeScore, typically with a 42-day time constant. It reflects your long-term fitness base and training history.",
        keywords: ["lts", "fitness", "base", "long term"]
      },
      {
        question: "What is Fatigue (Short Term Stress - STS)?",
        beginnerAnswer: "How tired you are right now from your recent rides (last week or so).",
        technicalAnswer: "Short Term Stress (STS) is an exponentially weighted moving average of your daily BikeScore, typically with a 7-day time constant. It represents your current workload and recent efforts.",
        keywords: ["sts", "fatigue", "tired", "short term"]
      },
      {
        question: "What is Form (SB)?",
        beginnerAnswer: "Your 'freshness'. If it's a positive number, you're rested and ready to race. If it's deeply negative, you're very tired and need a break.",
        technicalAnswer: "Stress Balance (SB) is the difference between Fitness (LTS) and Fatigue (STS). A negative balance indicates a state of overload, while a positive balance indicates 'tapering', freshness, and recovery.",
        keywords: ["sb", "form", "freshness", "rested", "ready"]
      },
      {
        question: "How does the Performance Management Chart (PMC) display training load alongside fitness?",
        beginnerAnswer: "The chart separates your daily workouts from your long-term fitness trends. The main chart tracks your Fitness (LTS), Fatigue (STS), and Form (SB) over weeks and months. The lower chart displays your daily workout volume (BikeScore) and intensity (Relative Intensity), letting you see exactly how individual hard rides or rest days impact your overall fatigue and form.",
        technicalAnswer: "The PMC decouples continuous physiological state variables from discrete daily training impulses. Fitness (LTS), Fatigue (STS), and Form (SB) model the athlete's cumulative impulse-response using Banister exponentially weighted moving averages. Below, daily training dose (BikeScore) and session Relative Intensity (RI = xPower / CP) are charted chronologically on their own scale with a 1.00 threshold guideline, preventing single high-stress sessions from distorting the vertical scale of the multi-week fitness curves.",
        keywords: ["pmc", "performance management chart", "bikescore", "relative intensity", "ri", "impulse", "lts", "sts", "sb"]
      }
    ]
  },
  {
    name: "Physics & Equipment",
    items: [
      {
        question: "What is CdA (Aero Drag)?",
        beginnerAnswer: "CdA describes how 'slippery' you are in the wind. A smaller number means you are more aerodynamic and can go faster for the same effort. It's why riding in the 'drops' is faster than sitting upright on the 'tops'.",
        technicalAnswer: "CdA is the product of the Drag Coefficient (Cd) and Projected Frontal Area (A). It represents the effective aerodynamic area of the rider and bike. In our model, changing your Riding Position (Tops, Hoods, Drops) adjusts this constant to estimate power losses due to air density and velocity.",
        keywords: ["cda", "drag", "aero", "wind", "aerodynamics", "position", "drops", "hoods"]
      },
      {
        question: "What is Crr (Rolling Resistance)?",
        beginnerAnswer: "Crr is how much your tires 'stick' to the ground. Rougher surfaces or knobby tires have higher resistance, making you work harder to maintain speed.",
        technicalAnswer: "The Coefficient of Rolling Resistance (Crr) quantifies the energy lost as a tire deforms while rolling. We adjust this based on your selected Surface Type (Road, Gravel, MTB) to account for varying friction and vibration losses in the virtual power engine.",
        keywords: ["crr", "tires", "resistance", "friction", "road", "gravel", "surface"]
      },
      {
        question: "How does Equipment weight affect speed?",
        beginnerAnswer: "Heavier bikes require more energy to accelerate and to pull uphill against gravity. On flat roads, weight matters much less than aerodynamics.",
        technicalAnswer: "Mass directly affects the Force of Gravity (Fg = m · g · sin(θ)) and the Force of Acceleration (Fa = m · a). By defining your Bike Weight in Settings and effective-dated Body Weight on Athlete, we can accurately calculate the power required to overcome gravitational potential energy on gradients.",
        keywords: ["weight", "gravity", "climbing", "mass", "acceleration"]
      }
    ]
  },
  {
    name: "Cycling Dynamics & Biomechanics",
    items: [
      {
        question: "How do I configure a Custom activity chart?",
        beginnerAnswer: "Open Activity > Custom. Choose one Primary X field and one or more Primary Y metrics. Each metric uses a distinct colour and labelled unit on the shared numeric axis. Choose Line or Scatter and export the chart as PNG.",
        technicalAnswer: "Custom charts use finite recorded telemetry values on a single X and Y axis, without changing the established Metric Analysis or Cycling Dynamics charts. Mixed-unit Y metrics share raw numeric values, are explicitly labelled and are not normalised. Angular metrics use scatter; line segments follow acquisition order and missing observations are not filled. Selections remain local to the selected activity view and are not saved to the settings database."
      },
      {
        question: "How do I display average lines and power zones?",
        beginnerAnswer: "In Activity > Analysis, enable Show Averages to see the selected metrics' activity-average reference lines. In Metric Curve, select Power or Heart Rate and enable Zones to see the corresponding configured intensity bands. Best Splits uses the same covered-duration engine; By Gradient uses qualified distance and elevation. Performance > Metric Curve uses the same duration method, with All Time Best and Period Best (one Best curve for All Time). Activity shows All Time Best and 90 Day Best. CP is a power-only reference; historical coverage and exclusions are disclosed.",
        technicalAnswer: "Average lines are independent of smoothing: existing activity summary averages are retained, while altitude, slope and W' Balance use finite raw-sample means. Missing averages are omitted. The activity power curve uses the applied activity reference CP; the historical curve uses the current dated reference CP as a comparison benchmark, not a claim about historical zone membership."
      },
      {
        question: "How are Cycling Dynamics presented in VeloAnalytics?",
        beginnerAnswer: "VeloAnalytics presents Cycling Dynamics across a synchronized three-tier architecture: (1) In Metric Analysis, core engine metrics (Power, Cadence, HR, Speed) scrub synchronously with your route. (2) In the Cycling Dynamics Timeline panel, dedicated scatter charts display your Left/Right Balance, Left and Right Platform Center Offset (PCO), Power Phase Start/End angles, and Seated vs. Standing status. (3) In the Cycling Dynamics Biomechanics panel below, 360° circular crank dials and anatomical pedal models provide visual readouts of your drive arcs and foot pressure.",
        technicalAnswer: "VeloAnalytics implements a three-tier synchronized architecture: Tier 1 (Metric Analysis) provides physiological and environmental streams; Tier 2 (Cycling Dynamics Timeline - CyclingDynamicsCharts) delivers high-resolution scatter channels for L/R Balance, Left/Right PCO (centered at 0 mm with Avg benchmarks), Power Phase Start/End (with Drive vs. Peak toggles), Rider Position, Torque Effectiveness, and Pedal Smoothness, featuring Time vs. Distance axes, Power Heatmap coloring, and 30s trendlines; Tier 3 (Cycling Dynamics Biomechanics - CyclingDynamicsSection) renders open 360° polar vector dials, anatomical pedal models with ±15 mm safety clamping, and Max Avg Power sliding windows (5s, 1m, 5m, 20m). All tiers are cross-wired via a global synchronized scrubber.",
        keywords: ["dynamics", "garmin", "scrubbing", "timeline", "max avg power", "pco", "power phase", "balance", "three-tier"]
      },
      {
        question: "What is Garmin / Favero Cycling Dynamics?",
        beginnerAnswer: "Cycling Dynamics is advanced pedaling telemetry recorded by dual-sided power pedals (like Garmin Rally/Vector or Favero Assioma DUO). It reveals how you pedal, where your feet apply pressure, and whether you are balanced.",
        technicalAnswer: "Cycling Dynamics is an ANT+ and Bluetooth protocol standard that streams per-stroke biomechanical telemetry inside FIT record messages. This includes Left/Right balance, Platform Center Offset (PCO), angular Power Phase (PP), Peak Power Phase (PPP), Torque Effectiveness (TE), Pedal Smoothness (PS), and seated vs. standing transitions.",
        keywords: ["dynamics", "pedals", "garmin", "assioma", "rally", "vector", "biomechanics", "pedaling"]
      },
      {
        question: "What is the purpose of the '30s Trend Baseline' button in the Dynamics Timeline?",
        beginnerAnswer: "Because human pedaling naturally fluctuates from stroke to stroke, raw scatter dots can look noisy. Turning on the '30s Baseline' draws a smooth dashed line through the middle of your points, making it easy to see if your leg balance or foot pressure is steadily drifting over time as you get tired.",
        technicalAnswer: "The 30s Trend Baseline calculates a centered 30-second moving average (TREND_WINDOW = 30) across each dynamics stream (Balance, Left/Right PCO, and Power Phase Start/End). By filtering out high-frequency stochastic variance, it isolates macro biomechanical trends—such as progressive unilateral balance decay or outward foot displacement during sustained threshold intervals.",
        keywords: ["trend", "baseline", "30s", "rolling average", "noise", "fatigue", "drift"]
      },
      {
        question: "How does the 'Lock Scrubber' button work across panels?",
        beginnerAnswer: "Normally, moving your mouse off a chart clears your selection and resets the dials to whole-ride averages. Clicking any point on a timeline (or clicking 'Lock Scrubber') freezes the vertical scrubber needle right there. This lets you freely scroll down to inspect your 360° crank dials or zoom into the GPS map without losing your place. Clicking it again unlocks the needle.",
        technicalAnswer: "VeloAnalytics maintains a unified global activePoint and isPointLocked state at the root level. When locked, the vertical reference line pins across Metric Analysis and the Dynamics Timeline, the lock badge turns red ('Scrubber Locked'), the circular crank dials switch to instantaneous 'Live Stroke Mode' displaying that exact stroke's power, cadence, and angles, and the Activity Map centers on the corresponding GPS coordinate.",
        keywords: ["lock", "scrubber", "freeze", "pin", "inspect", "hover", "synchronized", "map"]
      },
      {
        question: "What do the 'Live Stroke' badge and dashed 'Habitual Ride Avg' arc mean in the Power Phase dial?",
        beginnerAnswer: "When you hover or lock onto a point in the timeline, a blue 'Live Stroke' badge appears above the dials showing that single pedal stroke's watts, cadence, and seated/standing position. In the dial, the bright colored arc shows that specific stroke, while a faint dashed gray arc appears underneath showing your overall ride average. This lets you see if you started pedaling earlier or pushed through a wider sweep during that hard effort.",
        technicalAnswer: "In Live Stroke Mode (activePoint !== null), the dial transitions from ride-wide aggregates to single-stroke polar geometry. Telemetry (timestamp, instantaneous power, cadence, rider position) displays in the header badge. The solid arc renders the instantaneous Power Phase (PP) and Peak Power Phase (PPP) for that specific revolution, while the subtle dashed arc (Habitual Ride Avg) projects the athlete's entire-activity mean propulsive sector along the same angular track, providing instantaneous biomechanical benchmarking against the rider's baseline signature.",
        keywords: ["live stroke", "habitual", "average", "arc", "polar dial", "instantaneous", "power phase", "comparison"]
      },
      {
        question: "How does the 'Max Avg Power' selector work in Cycling Dynamics?",
        beginnerAnswer: "Clicking '5 sec', '1 min', '5 min', or '20 min' automatically locates your highest mean maximal power effort of that duration during the ride, and updates the crank clocks and pedal offset diagrams to show how your mechanics held up under that peak load.",
        technicalAnswer: "The Max Avg Power controller scans your ride's power time-series for the sliding window of maximal mean power (MMP). It extracts the subset of records for that window and dynamically recalculates Left/Right balance, average Left/Right PCO, and angular start/end arcs for both full and peak power phase.",
        keywords: ["max avg power", "peak", "effort", "5 min", "20 min", "window", "sprint", "power phase"]
      },
      {
        question: "What is Platform Center Offset (PCO) and how is it oriented?",
        beginnerAnswer: "PCO tells you where your foot presses down on the pedal relative to the exact center of the pedal spindle. A positive number (+) means your foot is pushing toward the outside (outboard), away from the bike. A negative number (-) means you are pushing toward the inside (inboard), toward the crank arm. Our pedal graphics accurately place the pedal spindle on the crank side for both left and right pedals.",
        technicalAnswer: "Platform Center Offset (PCO) is measured in millimeters (-30 mm to +30 mm) from the center of the pedal platform. Following the Garmin specification, positive values indicate outboard force (lateral force away from the frame), and negative values indicate inboard force (medial force toward the crank arm). In VeloAnalytics, pedal models reflect true anatomy: Left pedal spindle connects on the right (with + Outboard to the left and − Inboard to the right), while the Right pedal spindle connects on the left (with − Inboard to the left and + Outboard to the right). A safety clamp restricts visual needle translation to ±15 mm while reporting the true numerical offset.",
        keywords: ["pco", "cleat", "offset", "spindle", "inboard", "outboard", "anatomy", "bike fit"]
      },
      {
        question: "What are Power Phase (PP) and Peak Power Phase (PPP)?",
        beginnerAnswer: "Think of your pedal stroke as a clock (12 o'clock is 0° / TDC, 6 o'clock is 180° / BDC). Power Phase is the range of degrees where you push forward and down. Peak Power Phase is the 'sweet spot' where you produce more than 50% of your power.",
        technicalAnswer: "Power Phase defines the crank arc (in degrees from Top Dead Center at 0°) where positive propulsive torque is generated (typically starting around 10°-25° and ending around 200°-220°). Peak Power Phase represents the concentrated angular sector generating the top 50% of driving force (often 65°-115°).",
        keywords: ["power phase", "peak", "angle", "crank", "degrees", "stroke", "pedal clock", "tdc", "bdc"]
      },
      {
        question: "Why don't I see the Cycling Dynamics charts on my ride?",
        beginnerAnswer: "The Cycling Dynamics section and Dynamics metric lanes only appear automatically when your ride was recorded with dual-sided power pedals that support dynamics. If you ride on a smart trainer or single-sided crank arm, these charts remain completely hidden to keep your dashboard clean.",
        technicalAnswer: "VeloAnalytics inspects binary FIT record messages for dual-channel fields (left_right_balance, left_pco, left_power_phase). If no dual-sided dynamics fields exist, the parser flags hasCyclingDynamics as false, and both the dedicated Biomechanics section and the Metric Analysis dynamics lanes remain unrendered.",
        keywords: ["missing", "invisible", "hidden", "why", "single sided", "dual sided", "trainer"]
      },
      {
        question: "What are Torque Effectiveness and Pedal Smoothness?",
        beginnerAnswer: "Torque Effectiveness measures whether your relaxing leg is resting like dead weight on the pedal during the upstroke. Pedal Smoothness measures how evenly power is spread throughout the complete circular rotation.",
        technicalAnswer: "Torque Effectiveness (TE, in %) calculates (Positive Torque + Negative Torque) ÷ Positive Torque × 100. 100% means zero negative drag on the backstroke. Pedal Smoothness (PS, in %) calculates Average Power ÷ Peak Power × 100 across each revolution (typically 15-25% for road cyclists).",
        keywords: ["torque effectiveness", "pedal smoothness", "te", "ps", "efficiency", "upstroke"]
      },
      {
        question: "What CSV spreadsheets can I export from Cycling Dynamics?",
        beginnerAnswer: "You can export four dedicated CSV spreadsheets: Dynamics Time-Series Data (second-by-second stroke telemetry), Dynamics Rolling Trends (smoothed 30s balance and PCO baselines), Dynamics Summary & Position Breakdown (overall stats and seated vs. standing posture), and Peak Power Window Dynamics (biomechanics during your 5s, 1m, 5m, 20m, or 60m peak power efforts). Both panels also support day and dark mode high-resolution PNG image exports.",
        technicalAnswer: "From the Cycling Dynamics Timeline panel, you can export full second-by-second FIT dynamics time-series or 30-second rolling trend baselines (Balance, Left/Right PCO, and Power Phase start/end/arc angles). From the Cycling Dynamics Biomechanics panel, you can export the ride-wide aggregate and seated vs. standing posture telemetry, or the exact MMP-windowed biomechanics corresponding to the active peak power selection (5s, 1m, 5m, 20m, 60m). All CSV files format ISO timestamps, elapsed seconds, balance percentages, millimeter PCO offsets, and angular degree arcs.",
        keywords: ["csv", "export", "dynamics", "time-series", "trends", "peak power", "seated standing", "biomechanics", "spreadsheet"]
      }
    ]
  },
  {
    name: "Maps & Weather",
    items: [
      {
        question: "How do I set up External API Keys (Maps/Weather)?",
        beginnerAnswer: "You can paste your Google Maps and OpenWeatherMap keys directly into the General tab in Settings, under Maps & Weather. This lets you see maps and weather stats for your rides.",
        technicalAnswer: "VeloAnalytics implements a priority-based waterfall for secrets. It first looks in the Settings Panel (localStorage). If empty, it falls back to build-time environment variables (VITE_GOOGLE_MAPS_API_KEY, VITE_OPENWEATHERMAP_API_KEY). This allows for easy local development while maintaining flexible BYOK (Bring Your Own Key) capabilities.",
        keywords: ["api", "keys", "google maps", "weather", "secrets", "environment"]
      }
    ]
  },
  {
    name: "Platform",
    items: [
      {
        question: "How do I navigate the three pages?",
        beginnerAnswer: "Performance is the default page for cycling-only historical analysis. Choose one shared date period for the best power curve, PMC, training load and volume charts. Activity contains the searchable, collapsible catalogue and individual ride analysis tabs. Athlete manages effective-dated physiological parameters and descriptive activity totals. Manage global training zones and equipment in Settings.",
        technicalAnswer: "The three pages share application state. Athlete is the sole physiological configuration editor. Parameter versions have inclusive starts and derived exclusive ends at the next version's start. Same-day superseded versions have empty intervals. Historical corrections retain their version; confirmed deletion reconnects dates and resequences versions. Baseline version 0 remains editable. Settings > Zones owns power and heart rate zone percentages as global classification settings, with adjoining boundaries updated together and the final range open. Each activity uses its attributable historical CP and maximum heart rate to calculate absolute thresholds. Changing a global zone policy invalidates affected historical classifications. Previously dated zone configurations are retained as inactive migration evidence in configuration exports. Reopen affected activities to refresh their calculations; legacy caches without sufficient evidence or changed virtual-power mass require original-source reprocessing. PMC and load are withheld for scopes with unqualified results.",
        keywords: ["navigation", "athlete", "activity", "history", "pages"]
      },
      {
        question: "How do I upload activities?",
        beginnerAnswer: "Just click the 'Upload' button in the top bar and pick your ride files from your computer or phone.",
        technicalAnswer: "Select industry-standard .fit files via the Upload screen. Our parser extracts Global Positioning System (GPS), Power, Heart Rate, and Cadence data for local browser storage.",
        keywords: ["import", "files", "fit", "uploading"]
      },
      {
        question: "What is the Activity Catalogue search syntax?",
        beginnerAnswer: "You can find specific rides instantly using prefixes! Try typing 'score:100' to see only rides with that stress score, 'watts:250' for specific power efforts, or 'time:1h' for ride length. You can also search by 'date:2026' or 'file:Lunch'.",
        technicalAnswer: "The history search engine uses strict field-mapping. Supported prefixes include: score: (BikeScore), watts: (Avg Power), time: (Duration), date: (Activity Date), file: (Original Filename), and name: (Activity Name). Combinations like 'MyWhoosh score:120' are supported using AND logic.",
        keywords: ["search", "filter", "syntax", "how to", "commands", "prefix", "format", "find", "score", "watts", "time", "date"]
      },
      {
        question: "How do I find a specific ride in my long history?",
        beginnerAnswer: "Use the search bar in the Activity Catalogue! You can search generally by name, or use strict commands like 'score:90', 'watts:250', or 'time:1h' to be more precise.",
        technicalAnswer: "The search supports a tokenized syntax. You can use prefixes like score:, bikescore:, watts:, p:, w:, date:, name:, file:, and time: to filter specific data fields without ambiguity.",
        keywords: ["search", "filter", "find", "history", "bikescore", "power", "wattage", "duration", "time", "syntax"]
      },
      {
        question: "Can I search for metrics like BikeScore or Power?",
        beginnerAnswer: "Yes! High-performance search is built-in. If you want to find all rides where you hit a certain stress level or power average, just type the number into the history search bar.",
        technicalAnswer: "The activity filter performs string-based matching across numerical fields (BikeScore, AvgPower) and temporal fields. This allows users to cross-reference performance peaks without manually scrolling through months of data.",
        keywords: ["bikescore", "power", "search", "filter", "metrics", "stats"]
      },
      {
        question: "Is my data stored securely?",
        beginnerAnswer: "Yes. Your data stays on your device in your browser's private storage. We do not see, store, or sell your ride data.",
        technicalAnswer: "VeloAnalytics uses a local-first architecture. Data is persisted in your browser's IndexedDB storage (a secure, browser-based database). No Personally Identifiable Information (PII) or ride telemetry is transmitted to our servers beyond the initial application load.",
        keywords: ["privacy", "security", "database", "storage"]
      },
      {
        question: "Is VeloAnalytics open source or source available?",
        beginnerAnswer: "VeloAnalytics is source-available under a non-commercial license. Anyone can inspect the code and use it for their personal training, but commercial reuse and distribution are restricted.",
        technicalAnswer: "The project is licensed under the VeloAnalytics Software License Version 1.1 (Source-Available, Non-Commercial). Users and athletes are granted the right to inspect, build, modify, and audit the source code locally for non-commercial personal analysis. Commercial exploitation and unauthorized third-party redistribution are strictly prohibited without written consent from the author.",
        keywords: ["license", "source available", "open source", "commercial", "terms", "legal", "copyright"]
      },
      {
        question: "How does the FAQ search in Performance Insights work?",
        beginnerAnswer: "Type multiple words in any order—like 'power duration', 'training load', or 'garmin sleep'—and VeloAnalytics finds every FAQ containing all of your words, putting the closest title and keyword matches at the top.",
        technicalAnswer: "FAQ search uses multi-word AND token matching with punctuation normalization and weighted relevance ranking across question titles (+10), exact keywords (+12), partial keywords (+6), category names (+4), plain-English answers (+2), technical deep dives (+1), and multi-word exact phrases (+15), then sorts matching categories by highest top item score.",
        keywords: ["faq", "search", "help", "performance insights", "find", "keywords", "multi-word", "ranking", "guide"]
      }
    ]
  },
  {
    name: "Garmin Connect Sync",
    items: [
      {
        question: "How does Garmin Connect direct sync work across sports?",
        beginnerAnswer: "With one click on 'Sync Garmin' in the top bar, VeloAnalytics pulls your recent rides, XC ski workouts, runs, swims, strength sessions (including sets and reps), and overnight sleep and HRV automatically—no manual .FIT file exporting needed.",
        technicalAnswer: "VeloAnalytics connects directly to the Garmin Connect Personal API (via Rust HTTP in Tauri Desktop or the /api/garmin proxy on Web). All multisport activities are downloaded in native binary .FIT format and classified by classifyFitSport() / classifyGarminActivityType() into Cycling, XC Skiing, Running, Swimming, Strength, Rowing, Hiking, or Cross-Train alongside dailySleepData and dailyHrvData health endpoints.",
        keywords: ["garmin", "sync", "connect", "direct", "automatic", "activities", "fit", "sleep", "hrv", "multisport", "xc ski", "strength", "running", "swimming"]
      },
      {
        question: "How do I get a Garmin Personal API Key?",
        beginnerAnswer: "Go to developer.garmin.com and sign up for the Garmin Connect Developer Program (Personal API Key). Once approved, copy your generated Personal API Key and paste it into Settings > Garmin Connect in VeloAnalytics.",
        technicalAnswer: "Garmin Connect Personal API keys are issued via the Garmin Developer Portal (developer.garmin.com/gc-developer-program/personal/). In Settings > Garmin Connect, paste your Personal API Key into the single input field and click 'Test Connection'. The app directly exchanges your key for a short-lived bearer token via Garmin's token service. For detailed instructions, refer to 'docs/GARMIN_CONNECT_SETUP.md'.",
        keywords: ["garmin", "api", "key", "token", "setup", "developer", "credentials"]
      },
      {
        question: "Will syncing Garmin activities duplicate rides I already uploaded?",
        beginnerAnswer: "No! VeloAnalytics checks every ride's unique Garmin ID and file fingerprint before importing. If you already dragged in that ride file earlier, it will be skipped safely without creating doubles.",
        technicalAnswer: "Duplicate prevention uses a two-tier strategy: 1) External ID checking: The activity's Garmin activityId is cross-referenced against previously synced records in IndexedDB. 2) Content Fingerprinting: The raw binary payload hash and timestamp match existing local activity records, ensuring idempotent synchronizations without duplicate database entries.",
        keywords: ["duplicate", "deduplication", "garmin", "import", "skip", "idempotent", "clean"]
      },
      {
        question: "How do Garmin Sleep and HRV records sync?",
        beginnerAnswer: "When enabled, Garmin sync imports sleep and overnight HRV alongside activity files. The wellness records remain available for export in Settings > Maintenance.",
        technicalAnswer: "The existing Garmin health ingestion normalises dates and merges records non-destructively. Wellness analysis and readiness displays are retired.",
        keywords: ["sleep", "hrv", "wellness", "garmin", "sync", "export"]
      },
      {
        question: "Is my Garmin Connect data private and secure?",
        beginnerAnswer: "Yes, 100%. Your Garmin API credentials and ride files stay strictly on your device. We do not operate external tracking servers or store your passwords. Your tokens are saved only in your own device's private storage.",
        technicalAnswer: "All Garmin Personal API keys and session tokens are stored exclusively in client-side localStorage or Tauri's native secure app storage. In desktop Tauri builds, requests talk directly from your machine to connectapi.garmin.com over TLS. No telemetry, third-party relays, or intermediary data harvesting occurs.",
        keywords: ["privacy", "security", "credentials", "local", "secret", "token", "encryption", "safe"]
      },
      {
        question: "What should I do if Garmin sync fails or hits a rate limit?",
        beginnerAnswer: "Garmin limits how many requests you can make each minute. If you see a warning about rate limits, wait a few minutes before trying again. You can also test your connection anytime in Settings > Garmin Connect using the 'Test Connection' button.",
        technicalAnswer: "Garmin Connect Personal API imposes standard per-minute and daily rate limits (HTTP 429 Too Many Requests). The VeloAnalytics sync client implements exponential backoff and inspects HTTP response status codes. The 'Test Connection' button in Settings verifies your API key by exchanging it for a token and testing activity discovery before running bulk downloads.",
        keywords: ["rate limit", "429", "error", "failed", "test connection", "troubleshoot", "garmin"]
      }
    ]
  },
  {
    name: "Wellness Data Management",
    items: [
      {
        question: "How do I import my Garmin health data?",
        beginnerAnswer: "You can sync it automatically in one click with the new 'Sync Garmin' button in the top bar! Alternatively, you can still manually export your Sleep and HRV Status as CSV files from Garmin and upload them in Settings > Maintenance under 'Wellness Data'.",
        technicalAnswer: "VeloAnalytics supports automated retrieval via the Garmin Connect Personal API and manual CSV import. Records are merged and stored locally. Sleep, HRV and health CSV exports are available under Settings > Maintenance.",
        keywords: ["import", "garmin", "csv", "wellness", "health", "data", "upload", "sync"]
      },
      {
        question: "Which Garmin CSV export formats are supported?",
        beginnerAnswer: "Standard Garmin Sleep and HRV CSV exports across daily, weekly, and yearly views are supported. The parser detects the format automatically when uploaded.",
        technicalAnswer: "VeloAnalytics automatically parses standard Garmin CSV exports, normalizing timestamps into ISO dates and storing records locally in your browser.",
        keywords: ["garmin", "csv", "format", "sleep", "hrv", "wellness"]
      }
    ]
  },
  {
    name: "Maintenance & Portability",
    items: [
      {
        question: "How do I deploy VeloAnalytics to Vercel?",
        beginnerAnswer: "You can host your own private version of VeloAnalytics on Vercel for free. It involves connecting your GitHub account and pasting your sensitive API keys into Vercel's secure settings.",
        technicalAnswer: "Vercel is the recommended hosting provider for this Vite/React application. You can find a detailed Step-by-Step guide in the 'docs/DEPLOY_VERCEL.md' file in the project root. It covers environment variable configuration and CI/CD setup.",
        keywords: ["vercel", "deploy", "host", "online", "private", "website"]
      },
      {
        question: "Can I build VeloAnalytics as a desktop app with Tauri?",
        beginnerAnswer: "Yes! If you want a standalone app on your Windows or Mac computer that doesn't need a browser, you can use a tool called Tauri to build it. This is great for privacy and speed.",
        technicalAnswer: "Tauri allows you to bundle this web application into a native binary. A detailed Step-by-Step guide for installing the Rust toolchain and running the build command is available in 'docs/LOCAL_BUILD.md'.",
        keywords: ["tauri", "desktop", "app", "exe", "dmg", "local", "rust", "windows", "mac"]
      },
      {
        question: "How do I backup my data and settings?",
        beginnerAnswer: "Go to Settings > Maintenance. Download Config saves your preferences, credentials, strength templates, thresholds and bike profiles in a JSON file. Export .FIT Archive (ZIP) collects original activity files. Keep both exports private. The wellness section also provides CSV exports.",
        technicalAnswer: "Configuration schema 2 includes the canonical athlete profile, dated records and labelled legacy fallbacks. Schema 1 imports update only supplied undated fallbacks without replacing existing dated records. FIT archive export retrieves original activity files from IndexedDB and compresses them with fflate. Sleep, HRV and health CSVs can be exported separately.",
        keywords: ["backup", "export", "download", "save", "config", "zip", "fit archive", "json", "strength templates", "wellness"]
      },
      {
        question: "How do I restore a backup from another device?",
        beginnerAnswer: "Migration is a simple 2-step process: First, go to Settings > Maintenance and select your Config JSON file to restore all your settings, API keys, and bike profiles in one second. Second, drag and drop your .zip archive (or original .fit files) directly onto the app. VeloAnalytics will automatically unpack and parse all rides, instantly repopulating your detailed charts and database!",
        technicalAnswer: "First, import your veloanalytics_config_backup.json in Settings > Maintenance to validate and restore application settings, API secrets and athlete configuration before reload, with verified writes and attempted rollback on failure. Second, drop the veloanalytics_fit_archive.zip file onto the application dropzone. The background uploader automatically decompresses the archive in memory via unzipSync(), runs batch Web Worker parsing across all .fit files, and repopulates IndexedDB with full second-by-second telemetry, maps, and intervals.",
        keywords: ["restore", "import", "upload", "recovery", "migration", "zip", "unpack"]
      }
    ]
  },
  {
    name: "Multisport, XC Ski & Strength",
    items: [
      {
        question: "How does VeloAnalytics calculate training load across cycling, XC skiing, running, swimming, and strength?",
        beginnerAnswer: "VeloAnalytics uses transparent, open-science load models for every sport—never proprietary black-box scores—and puts everything onto the same 100-points-per-hour-at-threshold scale: BikeScore™ for power rides, PaceLoad for running and swimming, HRSS (heart-rate reserve) for XC skiing and HR-only cardio, and sRPE (1–10 effort rating) for gym strength or quick-logged sessions.",
        technicalAnswer: "All sports normalize to a unified 100 pts/hr threshold dose: 1) Cycling uses BikeScore™ ((t × xPower × RI) ÷ (CP × 3600)) × 100; 2) Running uses PaceLoad via Minetti (2002) Grade-Adjusted Pace polynomial with 25s EWMA and 4th-power weighting; 3) Swimming uses PaceLoad via Critical Swim Speed (CSS) hydrodynamic cubic scaling (ActiveHours × IR³ × 100); 4) XC Skiing, hiking, rowing, and non-power cardio use Banister HR-Reserve TRIMP normalized at LTHR (~88% HRR) into HRSS; 5) Strength and heart-rate-free sessions use Foster CR-10 Session-RPE: sRPE = Hours × (RPE ÷ 10)² × 100. Implied RI derives as √(Load ÷ (Hours × 100)).",
        keywords: ["open science", "paceload", "hrss", "srpe", "bikescore", "minetti", "gap", "css", "banister", "trimp", "foster", "rpe", "load", "multisport", "training load", "tss", "hrtss", "rpetss"]
      },
      {
        question: "How does Cross-Country Skiing (XC Skiing / XC SKI) work in VeloAnalytics?",
        beginnerAnswer: "Drop a .FIT file or sync from Garmin Connect and VeloAnalytics automatically detects classic, skate, or roller skiing as XC Skiing. Because snow speed changes with wax and snow conditions, VeloAnalytics shows both your speed (KM/H) and ski pace (MIN/KM), calculates your training stress from your heart rate (HRSS), and measures pace-to-heart-rate drift (Pa:HR) across the ski.",
        technicalAnswer: "classifyFitSport() and classifyGarminActivityType() map Garmin FIT sport 12 and cross_country_ski / skate_ski / classic_ski / nordic / roller_ski tags to SportCategory 'skiing' ('XC Skiing' / 'XC SKI'). XC Skiing computes Banister HRSS (falling back to sRPE if HR is absent), dual KM/H speed + MIN/KM pace, Elevation Gain, Efficiency Factor (Speed ÷ Avg HR), and Pa:HR decoupling without forcing dry-land running PaceLoad onto variable snow glide speeds.",
        keywords: ["xc", "xc ski", "xc skiing", "cross country", "nordic", "skate", "classic", "roller ski", "snow", "pa:hr", "hrss", "pace", "speed"]
      },
      {
        question: "How does the Strength & Sets panel work with Garmin workouts, tonnage, and Session RPE?",
        beginnerAnswer: "The Strength & Sets panel shows equal-width summary cards for Total Tonnage, Active Sets / Reps, and Exercises alongside a compact 1–10 Session RPE bar on the same row. Your exercise log mirrors Garmin's columns—numbering active sets chronologically from 1 to N, showing Weight, Reps, Volume, and (when present in the .FIT file) Time and Rest duration—and lets you edit weights or add sets right inside the table.",
        technicalAnswer: "StrengthAnalysisSection renders a balanced desktop KPI strip (Total Tonnage, Active Sets / Reps, Exercises, and Foster CR-10 1–10 Session RPE selector), plus a Garmin-aligned table featuring chronological sequential active set indices (1..N; rest rows excluded from active count), Exercise, conditional Time and Rest columns when durationSec/restSec telemetry exists in FIT set messages, Reps, editable Weight (KG or LBS), Volume (Reps × Weight), and inline delete/add actions. Editing Session RPE updates sRPE load and implied RI live when HR/power telemetry is absent, with CSV and PNG exports.",
        keywords: ["strength", "sets", "tonnage", "weight", "reps", "volume", "time", "rest", "rpe", "cr-10", "garmin", "gym", "lifting", "weights", "csv", "inline edit"]
      },
      {
        question: "How do I log a strength or multisport workout without a .FIT file?",
        beginnerAnswer: "Click the '+' (Quick-Log) button in the top bar or Activity Catalogue header. Pick any sport (including Strength, XC Skiing, Cycling, Running, Swimming, Rowing, Hiking, or Cross-Train), enter duration, optional distance/avg HR/RPE—or load a Strength template like Lower Body Strength—and save into your local catalogue. Only eligible dated cycling activities contribute to Performance.",
        technicalAnswer: "QuickLogModal creates a local ActivitySummary entry directly in IndexedDB without requiring binary FIT telemetry. It supports built-in StrengthTemplate presets (Lower Body Strength, Upper Push / Pull, Cyclist Core & Stability), automatic stressSource assignment (HRSS when Avg HR is provided vs. Foster CR-10 sRPE otherwise), and instant inclusion in PMC, Training Load, and Volume Trends.",
        keywords: ["quick log", "quick-log", "manual", "log", "plus", "template", "no fit", "gym", "strength", "xc ski"]
      },
      {
        question: "Why do the sport filter bars in PMC, Training Load, and Volume Trends only show certain sports?",
        beginnerAnswer: "VeloAnalytics keeps your dashboard clean by automatically scanning your uploaded workouts and showing filter buttons only for the sports you actually log. If you ride and lift weights, you will see Bike and Strength; as soon as you add XC Skiing or Running, those filters appear automatically.",
        technicalAnswer: "PmcAnalysis, TrainingLoadAnalysis, and VolumeTrendsAnalysis dynamically derive availableSports from the active activities collection ordered canonically via ALL_SPORTS_ORDER. Toggling individual sport capsules updates per-sport stacked load/volume bars and allows isolating single-sport or combined multisport PMC curves (LTS, STS, SB).",
        keywords: ["filter", "sport filter", "adaptive", "pmc", "training load", "volume trends", "available sports", "multisport"]
      },
    ]
  }
];

const FAQ_SYNONYMS: Record<string, string[]> = {
  xc: ['skiing', 'ski', 'cross', 'nordic'],
  nordic: ['skiing', 'xc', 'cross'],
  skate: ['skiing', 'xc'],
  classic: ['skiing', 'xc'],
  ski: ['skiing', 'xc'],
  tss: ['bikescore', 'paceload', 'hrss', 'srpe', 'load', 'stress', 'open'],
  hrtss: ['hrss', 'banister', 'trimp', 'load'],
  rpetss: ['srpe', 'foster', 'rpe', 'load'],
  ftp: ['cp', 'critical', 'threshold'],
  np: ['xpower', 'isopower'],
  if: ['ri', 'relative', 'intensity'],
  weights: ['strength', 'tonnage', 'sets', 'lifting'],
  lifting: ['strength', 'tonnage', 'sets', 'weights'],
  gym: ['strength', 'sets', 'tonnage', 'quick'],
  mac: ['macos', 'apple', 'dmg', 'desktop', 'tauri'],
  win: ['windows', 'msi', 'exe', 'desktop'],
  windows: ['desktop', 'tauri', 'msi', 'exe'],
  linux: ['desktop', 'tauri', 'appimage', 'deb'],
  apple: ['macos', 'desktop', 'tauri'],
};

const normalizeFaqText = (value: string): string =>
  value
    .toLowerCase()
    .replace(/['’™®]/g, '')
    .replace(/[-_/]+/g, ' ');

export const FAQSection: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>(FAQ_DATA[0].name);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);

  const toggleItem = (question: string) => {
    setExpandedItems(prev => 
      prev.includes(question) 
        ? prev.filter(q => q !== question) 
        : [...prev, question]
    );
  };

  const normalizedQuery = normalizeFaqText(searchQuery.trim());
  const queryTokens = normalizedQuery
    ? normalizedQuery
        .split(/\s+/)
        .map(t => t.replace(/^[.,?!;:'"()]+|[.,?!;:'"()]+$/g, ''))
        .map(t => (t === '.fit' ? 'fit' : t))
        .filter(Boolean)
    : [];
  const hasActiveSearch = queryTokens.length > 0;

  const scoreFaqItem = (item: FAQItem, categoryName: string): number => {
    if (!hasActiveSearch) return 0;

    const question = normalizeFaqText(item.question);
    const categoryLower = normalizeFaqText(categoryName);
    const keywords = (item.keywords || []).map(k => normalizeFaqText(k));
    const beginner = normalizeFaqText(item.beginnerAnswer);
    const technical = normalizeFaqText(item.technicalAnswer);

    let totalScore = 0;

    for (const token of queryTokens) {
      const candidates = [token, ...(FAQ_SYNONYMS[token] || [])];
      let bestTokenScore = -1;

      for (const candidate of candidates) {
        const isExactToken = candidate === token;
        const penalty = isExactToken ? 1 : 0.65;
        const inQuestion = question.includes(candidate);
        const exactKeyword = keywords.some(k => k === candidate);
        const inKeywords = exactKeyword || keywords.some(k => k.includes(candidate));
        const inCategory = categoryLower.includes(candidate);
        const inBeginner = beginner.includes(candidate);
        const inTechnical = technical.includes(candidate);

        if (!inQuestion && !inKeywords && !inCategory && !inBeginner && !inTechnical) {
          continue;
        }

        let candidateScore = 0;
        if (inQuestion) candidateScore += 10;
        if (exactKeyword) candidateScore += 12;
        else if (inKeywords) candidateScore += 6;
        if (inCategory) candidateScore += 4;
        if (inBeginner) candidateScore += 2;
        if (inTechnical) candidateScore += 1;

        candidateScore = Math.round(candidateScore * penalty);
        if (candidateScore > bestTokenScore) {
          bestTokenScore = candidateScore;
        }
      }

      if (bestTokenScore < 0) {
        return -1;
      }

      totalScore += bestTokenScore;
    }

    if (queryTokens.length > 1) {
      const cleanedPhrase = queryTokens.join(' ');
      if (question.includes(cleanedPhrase)) totalScore += 15;
      if (keywords.some(k => k === cleanedPhrase)) totalScore += 15;
      if (beginner.includes(cleanedPhrase) || technical.includes(cleanedPhrase)) totalScore += 4;
    }

    return totalScore;
  };

  const filteredCategories = FAQ_DATA.map(category => {
    if (!hasActiveSearch) {
      return { ...category, topScore: 0 };
    }

    const scoredItems = category.items
      .map(item => ({ item, score: scoreFaqItem(item, category.name) }))
      .filter(entry => entry.score >= 0)
      .sort((a, b) => b.score - a.score);

    return {
      ...category,
      items: scoredItems.map(entry => entry.item),
      topScore: scoredItems.length > 0 ? scoredItems[0].score : -1
    };
  })
    .filter(category => category.items.length > 0)
    .sort((a, b) => (hasActiveSearch ? b.topScore - a.topScore : 0));

  const totalMatches = filteredCategories.reduce((sum, cat) => sum + cat.items.length, 0);

  return (
    <div className="space-y-6">
      {/* Search Bar */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-app-muted" />
          <input 
            type="text"
            placeholder="Try 'xc ski', 'strength sets', 'sport cv', 'paceload', 'apple fm', or 'garmin sleep'..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-app-bg/50 border border-app-border rounded-2xl py-3 pl-12 pr-10 text-sm focus:outline-none focus:border-orange-500/50 transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear FAQ search"
              title="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-app-muted hover:text-app-text hover:bg-app-card transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {hasActiveSearch && totalMatches > 0 && (
          <p className="text-[10px] font-bold uppercase tracking-widest text-app-muted ml-2">
            Showing {totalMatches} matching {totalMatches === 1 ? 'topic' : 'topics'} across {filteredCategories.length} {filteredCategories.length === 1 ? 'category' : 'categories'}
          </p>
        )}
      </div>

      {!hasActiveSearch && (
        <ScrollableCapsules className="self-start w-fit">
          {FAQ_DATA.map(category => (
            <button
              key={category.name}
              onClick={() => setActiveCategory(category.name)}
              className={cn(
                "px-4 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap shrink-0",
                activeCategory === category.name 
                  ? "bg-orange-500 text-black shadow-lg shadow-orange-500/20" 
                  : "text-app-muted hover:text-app-text"
              )}
            >
              {category.name}
            </button>
          ))}
        </ScrollableCapsules>
      )}

      <div className="space-y-3">
        {filteredCategories.map(category => (
          <div key={category.name} className="space-y-3">
            {(hasActiveSearch || activeCategory === category.name) && (
              <h4 className="text-[10px] font-bold uppercase tracking-widest text-orange-500 mt-6 ml-2">
                {category.name}
              </h4>
            )}
            {(hasActiveSearch || activeCategory === category.name) && category.items.map((item) => (
              <div 
                key={item.question}
                className="bg-app-bg/30 border border-app-border rounded-2xl overflow-hidden transition-all hover:border-app-border/80"
              >
                <button
                  onClick={() => toggleItem(item.question)}
                  className="w-full flex items-center justify-between p-4 text-left group"
                >
                  <span className="text-sm font-semibold text-app-text group-hover:text-orange-500 transition-colors">
                    {item.question}
                  </span>
                  {expandedItems.includes(item.question) ? (
                    <ChevronDown className="w-4 h-4 text-orange-500" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-app-muted group-hover:text-orange-500" />
                  )}
                </button>
                <AnimatePresence>
                  {expandedItems.includes(item.question) && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="p-4 pt-0 space-y-4">
                        <div className="flex gap-4">
                          <div className="flex-1 space-y-2">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-orange-500/60">Plain English</span>
                            <p className="text-sm text-app-text leading-relaxed">
                              {item.beginnerAnswer}
                            </p>
                          </div>
                        </div>

                        <div className="bg-app-bg/40 border border-app-border/50 rounded-xl p-4 space-y-2">
                          <span className="text-[9px] font-bold uppercase tracking-widest text-app-muted">Technical Deep Dive</span>
                          <p className="text-xs text-app-muted leading-relaxed font-mono">
                            {item.technicalAnswer}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        ))}

        {filteredCategories.length === 0 && (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm text-app-muted">No results found for "{searchQuery}"</p>
            <p className="text-[11px] text-app-muted/70">Try fewer or broader keywords, or clear search to browse categories.</p>
          </div>
        )}
      </div>
    </div>
  );
};
