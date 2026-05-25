import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fitExportService } from './fitExport';
import { Decoder, Stream } from '@garmin/fitsdk';
import type { Session } from '../types/index';

function createSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'test-session-1',
    type: 'easy_run',
    title: 'Easy Run',
    durationMinutes: 45,
    estimatedDistanceKm: 9,
    paceTarget: { minPaceSecondsPerKm: 270, maxPaceSecondsPerKm: 300 },
    isCompleted: false,
    originalDate: '2026-06-01',
    scheduledDate: '2026-06-01',
    weekNumber: 3,
    trainingBlock: 'base',
    ...overrides,
  };
}

describe('FitExportService', () => {
  describe('canExport', () => {
    it('returns true for easy_run sessions', () => {
      const session = createSession({ type: 'easy_run' });
      expect(fitExportService.canExport(session)).toBe(true);
    });

    it('returns true for long_run sessions', () => {
      const session = createSession({ type: 'long_run' });
      expect(fitExportService.canExport(session)).toBe(true);
    });

    it('returns true for interval sessions', () => {
      const session = createSession({ type: 'interval' });
      expect(fitExportService.canExport(session)).toBe(true);
    });

    it('returns true for tempo sessions', () => {
      const session = createSession({ type: 'tempo' });
      expect(fitExportService.canExport(session)).toBe(true);
    });

    it('returns true for threshold sessions', () => {
      const session = createSession({ type: 'threshold' });
      expect(fitExportService.canExport(session)).toBe(true);
    });

    it('returns false for swim sessions', () => {
      const session = createSession({ type: 'swim' });
      expect(fitExportService.canExport(session)).toBe(false);
    });

    it('returns false for strength sessions', () => {
      const session = createSession({ type: 'strength' });
      expect(fitExportService.canExport(session)).toBe(false);
    });

    it('returns false for recovery_run sessions', () => {
      const session = createSession({ type: 'recovery_run' });
      expect(fitExportService.canExport(session)).toBe(false);
    });
  });

  describe('exportWorkout', () => {
    it('returns a Uint8Array for an easy run session', () => {
      const session = createSession({ type: 'easy_run' });
      const result = fitExportService.exportWorkout(session);
      expect(result).toBeInstanceOf(Uint8Array);
      expect(result.length).toBeGreaterThan(0);
    });

    it('produces a valid FIT file that can be decoded', () => {
      const session = createSession({
        type: 'easy_run',
        title: 'Morning Easy',
        paceTarget: { minPaceSecondsPerKm: 270, maxPaceSecondsPerKm: 300 },
      });
      const data = fitExportService.exportWorkout(session);

      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      expect(decoder.isFIT()).toBe(true);
      expect(decoder.checkIntegrity()).toBe(true);

      const { messages } = decoder.read();
      expect(messages.fileIdMesgs).toHaveLength(1);
      expect(messages.fileIdMesgs[0].type).toBe('workout');
      expect(messages.workoutMesgs).toHaveLength(1);
      expect(messages.workoutMesgs[0].sport).toBe('running');
      expect(messages.workoutMesgs[0].wktName).toBe('Morning Easy');
    });

    it('encodes interval session with repeat steps', () => {
      const session = createSession({
        type: 'interval',
        title: 'Interval Workout',
        durationMinutes: 50,
        paceTarget: { minPaceSecondsPerKm: 210, maxPaceSecondsPerKm: 230 },
        steps: [
          {
            type: 'work',
            distanceMeters: 800,
            paceTarget: { minPaceSecondsPerKm: 210, maxPaceSecondsPerKm: 230 },
            repetitions: 6,
          },
          {
            type: 'rest',
            durationSeconds: 90,
          },
        ],
      });

      const data = fitExportService.exportWorkout(session);
      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      expect(decoder.isFIT()).toBe(true);
      expect(decoder.checkIntegrity()).toBe(true);

      const { messages } = decoder.read();
      expect(messages.workoutMesgs[0].numValidSteps).toBe(3); // work + rest + repeat
      expect(messages.workoutStepMesgs).toHaveLength(3);

      // Work step
      const workStep = messages.workoutStepMesgs[0];
      expect(workStep.durationType).toBe('distance');
      expect(workStep.intensity).toBe('active');

      // Rest step
      const restStep = messages.workoutStepMesgs[1];
      expect(restStep.durationType).toBe('time');
      expect(restStep.intensity).toBe('rest');

      // Repeat step
      const repeatStep = messages.workoutStepMesgs[2];
      expect(repeatStep.durationType).toBe('repeatUntilStepsCmplt');
    });

    it('encodes tempo session with duration and pace target', () => {
      const session = createSession({
        type: 'tempo',
        title: 'Tempo Run',
        durationMinutes: 30,
        paceTarget: { minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 250 },
      });

      const data = fitExportService.exportWorkout(session);
      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      const { messages } = decoder.read();

      expect(messages.workoutMesgs[0].numValidSteps).toBe(1);
      expect(messages.workoutStepMesgs).toHaveLength(1);

      const step = messages.workoutStepMesgs[0];
      expect(step.durationType).toBe('time');
      expect(step.targetType).toBe('speed');
      expect(step.intensity).toBe('active');
    });

    it('encodes threshold session similarly to tempo', () => {
      const session = createSession({
        type: 'threshold',
        title: 'Threshold Run',
        durationMinutes: 25,
        paceTarget: { minPaceSecondsPerKm: 235, maxPaceSecondsPerKm: 240 },
      });

      const data = fitExportService.exportWorkout(session);
      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      const { messages } = decoder.read();

      expect(messages.workoutMesgs[0].numValidSteps).toBe(1);
      const step = messages.workoutStepMesgs[0];
      expect(step.durationType).toBe('time');
      expect(step.targetType).toBe('speed');
      expect(step.wktStepName).toBe('Threshold');
    });

    it('encodes long run with open duration and pace target', () => {
      const session = createSession({
        type: 'long_run',
        title: 'Sunday Long Run',
        durationMinutes: 100,
        paceTarget: { minPaceSecondsPerKm: 280, maxPaceSecondsPerKm: 310 },
      });

      const data = fitExportService.exportWorkout(session);
      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      const { messages } = decoder.read();

      expect(messages.workoutMesgs[0].numValidSteps).toBe(1);
      const step = messages.workoutStepMesgs[0];
      expect(step.durationType).toBe('open');
      expect(step.targetType).toBe('speed');
      expect(step.wktStepName).toBe('Long Run');
    });

    it('encodes easy run without pace target as open target', () => {
      const session = createSession({
        type: 'easy_run',
        title: 'Recovery Jog',
        paceTarget: undefined,
      });

      const data = fitExportService.exportWorkout(session);
      const decoder = new Decoder(Stream.fromArrayBuffer(data.buffer));
      const { messages } = decoder.read();

      const step = messages.workoutStepMesgs[0];
      expect(step.durationType).toBe('open');
      expect(step.targetType).toBe('open');
    });
  });

  describe('downloadWorkout', () => {
    let createObjectURLMock: ReturnType<typeof vi.fn>;
    let revokeObjectURLMock: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      createObjectURLMock = vi.fn().mockReturnValue('blob:http://localhost/test-blob');
      revokeObjectURLMock = vi.fn();
      globalThis.URL.createObjectURL = createObjectURLMock as unknown as typeof URL.createObjectURL;
      globalThis.URL.revokeObjectURL = revokeObjectURLMock as unknown as typeof URL.revokeObjectURL;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('creates a download link and triggers click', () => {
      const session = createSession({ title: 'Test Workout' });
      const clickMock = vi.fn();
      const appendChildMock = vi.spyOn(document.body, 'appendChild').mockImplementation((node) => {
        // Capture the anchor element
        if (node instanceof HTMLAnchorElement) {
          node.click = clickMock;
        }
        return node;
      });
      const removeChildMock = vi.spyOn(document.body, 'removeChild').mockImplementation((node) => node);

      fitExportService.downloadWorkout(session);

      expect(createObjectURLMock).toHaveBeenCalledTimes(1);
      expect(clickMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:http://localhost/test-blob');
      expect(removeChildMock).toHaveBeenCalledTimes(1);

      appendChildMock.mockRestore();
      removeChildMock.mockRestore();
    });

    it('uses session title as filename with .fit extension', () => {
      const session = createSession({ title: 'My Tempo Run' });
      let capturedAnchor: HTMLAnchorElement | null = null;

      const appendChildMock = vi.spyOn(document.body, 'appendChild').mockImplementation((node) => {
        if (node instanceof HTMLAnchorElement) {
          capturedAnchor = node;
          node.click = vi.fn();
        }
        return node;
      });
      vi.spyOn(document.body, 'removeChild').mockImplementation((node) => node);

      fitExportService.downloadWorkout(session);

      expect(capturedAnchor).not.toBeNull();
      expect(capturedAnchor!.download).toBe('My Tempo Run.fit');

      appendChildMock.mockRestore();
    });
  });
});
