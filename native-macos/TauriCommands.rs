// Historical Tauri Siri snapshot extension. Retained as a disabled compatibility entry point.

use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct VeloRideSnapshot {
    pub date: String,
    pub name: String,
    pub distanceKm: f64,
    pub durationMinutes: i32,
    pub xPower: Option<i32>,
    pub relativeIntensity: Option<f64>,
    pub avgPower: Option<i32>,
    pub avgHeartRate: Option<i32>,
    pub bikeScore: i32,
    pub workKilojoules: Option<i32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VeloTrainingBlock {
    pub totalRides: i32,
    pub totalKm: f64,
    pub totalHours: f64,
    pub totalBikeScore: i32,
}

#[allow(non_snake_case)]
#[derive(Debug, Serialize, Deserialize)]
pub struct AppleSiriSnapshot {
    pub timestamp: String,
    pub readinessScore: i32,
    pub readinessStatus: String,
    pub readinessModel: String,
    pub veloReadinessScore: Option<i32>,
    pub veloReadinessStatus: Option<String>,
    pub isVeloReadinessEnabled: Option<bool>,
    pub activeScoreType: Option<String>,
    pub stressBalance: i32,
    pub shortTermStress: i32,
    pub longTermStress: i32,
    pub sleepScore: Option<i32>,
    pub sleepDurationHours: Option<f64>,
    pub hrvOvernight: Option<f64>,
    pub latestRide: Option<VeloRideSnapshot>,
    pub trainingBlock7Days: Option<VeloTrainingBlock>,
    pub trainingBlock28Days: Option<VeloTrainingBlock>,
}

#[tauri::command]
pub fn sync_siri_snapshot(_snapshot: AppleSiriSnapshot) -> Result<bool, String> {
    // Retired: do not write or delete any snapshot file.
    Ok(false)
}
