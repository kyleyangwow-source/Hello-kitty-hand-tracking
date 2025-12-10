export interface FingerTip {
  name: string;
  index: number;
  color: string;
}

export const FINGER_TIPS: FingerTip[] = [
  { name: 'Thumb', index: 4, color: '#FF6B6B' },
  { name: 'Index', index: 8, color: '#4ECDC4' },
  { name: 'Middle', index: 12, color: '#45B7D1' },
  { name: 'Ring', index: 16, color: '#F9D56E' },
  { name: 'Pinky', index: 20, color: '#FF8E72' },
];

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export type HandLandmarkerResult = {
  landmarks: HandLandmark[][];
  worldLandmarks: HandLandmark[][];
  handedness: any[];
};

export enum AppState {
  LOADING_MODEL = 'LOADING_MODEL',
  WAITING_FOR_CAMERA = 'WAITING_FOR_CAMERA',
  TRACKING = 'TRACKING',
  ERROR = 'ERROR'
}