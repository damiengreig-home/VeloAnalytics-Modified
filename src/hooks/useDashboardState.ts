import { useState } from 'react';

export const useDashboardState = () => {
  const [isOverviewExpanded, setIsOverviewExpanded] = useState(true);
  const [isStrengthExpanded, setIsStrengthExpanded] = useState(true);
  const [isSwimExpanded, setIsSwimExpanded] = useState(true);
  const [isChartExpanded, setIsChartExpanded] = useState(true);
  const [isMapExpanded, setIsMapExpanded] = useState(true);
  const [isDetailsExpanded, setIsDetailsExpanded] = useState(true);
  const [isLapsExpanded, setIsLapsExpanded] = useState(true);
  const [isWPrimeExpanded, setIsWPrimeExpanded] = useState(true);
  const [isPowerCurveExpanded, setIsPowerCurveExpanded] = useState(true);
  const [isZonesExpanded, setIsZonesExpanded] = useState(true);
  const [isPmcExpanded, setIsPmcExpanded] = useState(true);
  const [isTrainingLoadExpanded, setIsTrainingLoadExpanded] = useState(true);
  const [isVolumeTrendsExpanded, setIsVolumeTrendsExpanded] = useState(true);
  const [isCyclingDynamicsExpanded, setIsCyclingDynamicsExpanded] = useState(true);
  const [isCyclingDynamicsChartsExpanded, setIsCyclingDynamicsChartsExpanded] = useState(true);
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(true);

  const [isAthletePhysiologyExpanded, setIsAthletePhysiologyExpanded] = useState(true);
  const [isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded] = useState(false);
  const [isAthleteZonesExpanded, setIsAthleteZonesExpanded] = useState(true);
  const [isAthleteEquipmentExpanded, setIsAthleteEquipmentExpanded] = useState(true);
  const [isHistoryPowerCurveExpanded, setIsHistoryPowerCurveExpanded] = useState(true);

  return {
    isOverviewExpanded, setIsOverviewExpanded,
    isStrengthExpanded, setIsStrengthExpanded,
    isSwimExpanded, setIsSwimExpanded,
    isChartExpanded, setIsChartExpanded,
    isMapExpanded, setIsMapExpanded,
    isDetailsExpanded, setIsDetailsExpanded,
    isLapsExpanded, setIsLapsExpanded,
    isWPrimeExpanded, setIsWPrimeExpanded,
    isPowerCurveExpanded, setIsPowerCurveExpanded,
    isZonesExpanded, setIsZonesExpanded,
    isPmcExpanded, setIsPmcExpanded,
    isTrainingLoadExpanded, setIsTrainingLoadExpanded,
    isVolumeTrendsExpanded, setIsVolumeTrendsExpanded,
    isCyclingDynamicsExpanded, setIsCyclingDynamicsExpanded,
    isCyclingDynamicsChartsExpanded, setIsCyclingDynamicsChartsExpanded,
    isHistoryExpanded, setIsHistoryExpanded,
    isAthletePhysiologyExpanded, setIsAthletePhysiologyExpanded,
    isAthleteConfigurationHistoryExpanded, setIsAthleteConfigurationHistoryExpanded,
    isAthleteZonesExpanded, setIsAthleteZonesExpanded,
    isAthleteEquipmentExpanded, setIsAthleteEquipmentExpanded,
    isHistoryPowerCurveExpanded, setIsHistoryPowerCurveExpanded
  };
};
