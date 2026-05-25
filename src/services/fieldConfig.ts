import type { SessionType } from '../types';

export type FormFieldId =
  | 'averagePace'
  | 'distance'
  | 'averageHeartRate'
  | 'temperature'
  | 'time'
  | 'workPace'
  | 'restPace'
  | 'repetitions'
  | 'manualOnly';

export interface FieldDefinition {
  id: FormFieldId;
  label: string;
  type: 'pace' | 'number' | 'duration' | 'toggle';
  unit?: string;
  placeholder?: string;
  required?: boolean;
}

export type SessionFieldConfig = Record<string, FieldDefinition[]>;

const FIELD_DEFINITIONS: Record<FormFieldId, FieldDefinition> = {
  averagePace: {
    id: 'averagePace',
    label: 'Average Pace',
    type: 'pace',
    unit: 'min/km',
    placeholder: '5:30',
    required: true,
  },
  distance: {
    id: 'distance',
    label: 'Distance',
    type: 'number',
    unit: 'km',
    placeholder: '10.0',
    required: true,
  },
  averageHeartRate: {
    id: 'averageHeartRate',
    label: 'Average Heart Rate',
    type: 'number',
    unit: 'bpm',
    placeholder: '145',
  },
  temperature: {
    id: 'temperature',
    label: 'Temperature',
    type: 'number',
    unit: '°C',
    placeholder: '20',
  },
  time: {
    id: 'time',
    label: 'Time',
    type: 'duration',
    unit: 'min',
    placeholder: '45:00',
  },
  workPace: {
    id: 'workPace',
    label: 'Work Pace',
    type: 'pace',
    unit: 'min/km',
    placeholder: '4:30',
    required: true,
  },
  restPace: {
    id: 'restPace',
    label: 'Rest Pace',
    type: 'pace',
    unit: 'min/km',
    placeholder: '6:00',
    required: true,
  },
  repetitions: {
    id: 'repetitions',
    label: 'Repetitions',
    type: 'number',
    placeholder: '6',
    required: true,
  },
  manualOnly: {
    id: 'manualOnly',
    label: 'Manual Only',
    type: 'toggle',
  },
};

const SESSION_FIELD_IDS: Record<string, FormFieldId[]> = {
  easy_run: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  long_run: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  interval: ['workPace', 'restPace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  tempo: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  threshold: ['averagePace', 'distance', 'averageHeartRate', 'temperature', 'time'],
  recovery_run: ['averagePace', 'distance', 'averageHeartRate', 'time'],
};

export const FIELD_CONFIG: SessionFieldConfig = Object.fromEntries(
  Object.entries(SESSION_FIELD_IDS).map(([sessionType, fieldIds]) => [
    sessionType,
    fieldIds.map((id) => FIELD_DEFINITIONS[id]),
  ])
);

/**
 * Returns the field definitions for a given session type.
 * Returns an empty array for session types without a configured field set.
 */
export function getFieldsForSessionType(sessionType: SessionType): FieldDefinition[] {
  return FIELD_CONFIG[sessionType] ?? [];
}
