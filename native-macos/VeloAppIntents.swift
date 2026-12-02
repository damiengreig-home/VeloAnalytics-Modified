import Swift
import Foundation

/**
 * VeloAppIntents.swift
 * 
 * Historical Apple snapshot types; Siri integration is retired in VeloAnalytics Modified.
 * Uses source-available VeloAnalytics & Golden Cheetah metrics:
 * - BikeScore™ (Training Stress Dose)
 * - xPower / IsoPower
 * - Relative Intensity (RI)
 * - Banister Performance Model: Stress Balance (SB), STS, LTS
 */

// MARK: - 1. State Snapshot Model
public struct VeloRideSnapshot: Codable {
    public let date: String
    public let name: String
    public let distanceKm: Double
    public let durationMinutes: Int
    public let xPower: Int?
    public let relativeIntensity: Double?
    public let avgPower: Int?
    public let avgHeartRate: Int?
    public let bikeScore: Int
    public let workKilojoules: Int?
}

public struct VeloTrainingBlock: Codable {
    public let totalRides: Int
    public let totalKm: Double
    public let totalHours: Double
    public let totalBikeScore: Int
}

public struct VeloSnapshot: Codable {
    public let timestamp: String
    public let readinessScore: Int
    public let readinessStatus: String
    public let readinessModel: String
    public let veloReadinessScore: Int?
    public let veloReadinessStatus: String?
    public let isVeloReadinessEnabled: Bool?
    public let activeScoreType: String?
    public let stressBalance: Int
    public let shortTermStress: Int
    public let longTermStress: Int
    public let sleepScore: Int?
    public let sleepDurationHours: Double?
    public let hrvOvernight: Double?
    public let latestRide: VeloRideSnapshot?
    public let trainingBlock7Days: VeloTrainingBlock?
    public let trainingBlock28Days: VeloTrainingBlock?
}

// MARK: - 2. Retired compatibility entry point
// Never read the historical snapshot or register App Intents / shortcuts.
public func loadVeloSnapshot() -> VeloSnapshot? {
    return nil
}
