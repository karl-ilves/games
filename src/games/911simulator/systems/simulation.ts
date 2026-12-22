import { DISTRICTS, MAX_ACTIVE_INCIDENTS } from '../catalog';
import { computeStreetPath } from '../world/cityWorld';
import {
    getRemainingNeedsForIncident,
    pickRandomScenario,
    saveCareer,
} from '../state/dispatchState';
import { ActiveIncident, DispatchGameState, EmergencyUnit, UnitType, Vec2 } from '../types';

export interface SimulationCallbacks {
    onIncomingCall: () => void;
    onIncidentSpawned: (incident: ActiveIncident) => void;
    onIncidentResolved: (incident: ActiveIncident, bonusCash: number, pbxAwarded: number) => void;
    onIncidentFailed: (incident: ActiveIncident) => void;
    onShiftEnded: () => void;
}

export class DispatchSimulation {
    private nextCallCooldownSec = 1.6;
    private ringTonePulseAcc = 0;

    public resetTimers(): void {
        this.nextCallCooldownSec = 1.5;
        this.ringTonePulseAcc = 0;
    }

    public step(state: DispatchGameState, dt: number, cb: SimulationCallbacks): void {
        if (state.phase !== 'shift') return;

        state.shiftTimeRemainingSec = Math.max(0, state.shiftTimeRemainingSec - dt);
        if (state.shiftTimeRemainingSec <= 0) {
            state.phase = 'ended';
            if (state.score > state.highScore) state.highScore = state.score;
            state.shiftNumber += 1;
            saveCareer(state);
            cb.onShiftEnded();
            return;
        }

        // Incoming 911 call lifecycle & spawn cadence
        if (state.activeCall) {
            if (!state.activeCall.answered) {
                state.activeCall.ringSecRemaining -= dt;
                this.ringTonePulseAcc += dt;
                if (state.activeCall.ringSecRemaining <= 0) {
                    // Missed incoming call turns directly into an urgent un-triaged street incident
                    const scenario = state.activeCall.scenario;
                    const district = DISTRICTS.find((d) => d.id === scenario.districtId) || DISTRICTS[0];
                    state.activeCall = null;
                    state.reputation = Math.max(0, state.reputation - 6);
                    if (scenario.requiredUnits.police + scenario.requiredUnits.fire + scenario.requiredUnits.ambulance > 0) {
                        const autoIncident: ActiveIncident = {
                            id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                            title: scenario.title,
                            category: scenario.category,
                            districtId: district.id,
                            districtName: district.name,
                            worldPos: { x: district.roadPos.x, z: district.roadPos.z },
                            severity: scenario.severity,
                            requiredUnits: { ...scenario.requiredUnits },
                            assignedUnitIds: [],
                            progress: 0,
                            timeRemainingSec: Math.max(24, scenario.durationSec - 8),
                            maxTimeSec: scenario.durationSec,
                            rewardCash: scenario.rewardCash,
                            rewardScore: scenario.rewardScore,
                            status: 'waiting',
                        };
                        state.incidents.push(autoIncident);
                        cb.onIncidentSpawned(autoIncident);
                    }
                }
            }
        } else if (state.incidents.length < MAX_ACTIVE_INCIDENTS) {
            this.nextCallCooldownSec -= dt;
            if (this.nextCallCooldownSec <= 0) {
                this.spawnIncomingCall(state, cb);
                this.nextCallCooldownSec = Math.max(5.5, 11.5 - state.shiftNumber * 0.6);
            }
        }

        // Update driving & returning emergency units
        for (const unit of state.units) {
            this.stepUnitMovement(unit, state.speedMultiplier, dt);
        }

        // Update active incidents & resolution progress
        const activeList: ActiveIncident[] = [];
        for (const incident of state.incidents) {
            const outcome = this.stepIncident(state, incident, dt);
            if (outcome === 'resolved') {
                this.releaseUnitsFromIncident(state, incident.id);
                state.resolvedCount += 1;
                state.streak += 1;
                const bonusCash = state.streak >= 3 ? 65 : 0;
                const earnedCash = incident.rewardCash + bonusCash;
                state.cash += earnedCash;
                state.score += incident.rewardScore + state.streak * 15;
                if (state.score > state.highScore) state.highScore = state.score;
                state.reputation = Math.min(100, state.reputation + 4);

                // Milestone PlayBux bonus every 3 resolved emergencies (capped at 45 PBX per shift)
                let pbxAwarded = 0;
                if (state.resolvedCount % 3 === 0 && state.pbxEarnedThisShift < 45) {
                    pbxAwarded = 15;
                    state.pbxEarnedThisShift += pbxAwarded;
                }

                if (state.selectedIncidentId === incident.id) {
                    state.selectedIncidentId = null;
                }
                saveCareer(state);
                cb.onIncidentResolved(incident, earnedCash, pbxAwarded);
            } else if (outcome === 'failed') {
                this.releaseUnitsFromIncident(state, incident.id);
                state.failedCount += 1;
                state.streak = 0;
                state.reputation = Math.max(0, state.reputation - 15);
                if (state.selectedIncidentId === incident.id) {
                    state.selectedIncidentId = null;
                }
                cb.onIncidentFailed(incident);
            } else {
                activeList.push(incident);
            }
        }
        state.incidents = activeList;

        if (!state.selectedIncidentId && state.incidents.length > 0) {
            state.selectedIncidentId = state.incidents[0].id;
        }
    }

    public consumeRingPulse(): boolean {
        if (this.ringTonePulseAcc >= 1.6) {
            this.ringTonePulseAcc = 0;
            return true;
        }
        return false;
    }

    private spawnIncomingCall(state: DispatchGameState, cb: SimulationCallbacks): void {
        const scenario = pickRandomScenario();
        state.activeCall = {
            callId: `call_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            scenario,
            transcript: [{ speaker: 'caller', text: scenario.openingLine }],
            usedOptionIds: [],
            revealedDistrict: state.callerLocatorUnlocked,
            revealedNeeds: false,
            calmLevel: 45,
            ringSecRemaining: 14,
            answered: false,
        };
        this.ringTonePulseAcc = 1.6;
        cb.onIncomingCall();
    }

    private stepUnitMovement(unit: EmergencyUnit, speedMult: number, dt: number): void {
        if (unit.status !== 'en_route' && unit.status !== 'returning') return;
        if (unit.pathIndex >= unit.path.length) {
            if (unit.status === 'en_route') {
                unit.status = 'on_scene';
            } else {
                unit.status = 'idle';
                unit.targetIncidentId = null;
            }
            return;
        }

        const target: Vec2 = unit.path[unit.pathIndex];
        const dx = target.x - unit.pos.x;
        const dz = target.z - unit.pos.z;
        const dist = Math.hypot(dx, dz);
        const speed = unit.baseSpeed * speedMult;
        const stepDist = speed * dt;

        if (dist <= stepDist || dist < 0.05) {
            unit.pos.x = target.x;
            unit.pos.z = target.z;
            unit.pathIndex += 1;
        } else {
            unit.pos.x += (dx / dist) * stepDist;
            unit.pos.z += (dz / dist) * stepDist;
            unit.heading = Math.atan2(dx, dz);
        }
    }

    private stepIncident(state: DispatchGameState, incident: ActiveIncident, dt: number): 'active' | 'resolved' | 'failed' {
        let matchingOnScene = 0;
        let matchingNeededTotal =
            incident.requiredUnits.police + incident.requiredUnits.fire + incident.requiredUnits.ambulance;
        if (matchingNeededTotal <= 0) matchingNeededTotal = 1;

        for (const uid of incident.assignedUnitIds) {
            const unit = state.units.find((u) => u.id === uid);
            if (unit && unit.status === 'on_scene' && incident.requiredUnits[unit.type] > 0) {
                matchingOnScene += 1;
            }
        }

        if (matchingOnScene > 0) {
            incident.status = 'in_progress';
            const remaining = getRemainingNeedsForIncident(state, incident);
            const missingCount = remaining.police + remaining.fire + remaining.ambulance;
            const allRequiredAssigned = missingCount === 0;
            const rate = allRequiredAssigned
                ? 22 + matchingOnScene * 7
                : 9 + matchingOnScene * 4;
            incident.progress = Math.min(100, incident.progress + rate * dt);
            // Slow timer countdown significantly once first responders are actively treating scene
            incident.timeRemainingSec = Math.max(0, incident.timeRemainingSec - dt * 0.25);

            if (incident.progress >= 100) {
                incident.status = 'resolved';
                return 'resolved';
            }
        } else {
            incident.status = 'waiting';
            incident.timeRemainingSec = Math.max(0, incident.timeRemainingSec - dt);
        }

        if (incident.timeRemainingSec <= 0) {
            incident.status = 'failed';
            return 'failed';
        }
        return 'active';
    }

    private releaseUnitsFromIncident(state: DispatchGameState, incidentId: string): void {
        for (const unit of state.units) {
            if (unit.targetIncidentId === incidentId) {
                unit.targetIncidentId = null;
                unit.status = 'returning';
                unit.path = computeStreetPath(unit.pos, unit.stationPos);
                unit.pathIndex = 0;
            }
        }
    }

    /**
     * Dispatches the nearest available emergency unit of the given type to an incident.
     */
    public dispatchUnit(state: DispatchGameState, incident: ActiveIncident, unitType: UnitType): EmergencyUnit | null {
        let bestUnit: EmergencyUnit | null = null;
        let bestDist = Infinity;

        for (const unit of state.units) {
            if (unit.type !== unitType) continue;
            if (unit.status !== 'idle' && unit.status !== 'returning') continue;
            const d = Math.hypot(unit.pos.x - incident.worldPos.x, unit.pos.z - incident.worldPos.z);
            if (d < bestDist) {
                bestDist = d;
                bestUnit = unit;
            }
        }

        if (!bestUnit) return null;

        bestUnit.status = 'en_route';
        bestUnit.targetIncidentId = incident.id;
        bestUnit.path = computeStreetPath(bestUnit.pos, incident.worldPos);
        bestUnit.pathIndex = 0;
        if (!incident.assignedUnitIds.includes(bestUnit.id)) {
            incident.assignedUnitIds.push(bestUnit.id);
        }
        return bestUnit;
    }

    /**
     * Automatically dispatches all nearest available required units to an incident.
     */
    public quickDispatchAllNeeded(state: DispatchGameState, incident: ActiveIncident): EmergencyUnit[] {
        const dispatched: EmergencyUnit[] = [];
        const remaining = getRemainingNeedsForIncident(state, incident);

        (['police', 'fire', 'ambulance'] as UnitType[]).forEach((type) => {
            for (let i = 0; i < remaining[type]; i++) {
                const u = this.dispatchUnit(state, incident, type);
                if (u) dispatched.push(u);
            }
        });

        return dispatched;
    }
}
