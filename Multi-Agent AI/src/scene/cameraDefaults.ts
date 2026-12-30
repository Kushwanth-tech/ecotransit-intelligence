export interface CameraGoal {
  id: number
  position: [number, number, number]
  target: [number, number, number]
}

export const DEFAULT_CAMERA_POSITION: [number, number, number] = [-30.0, 26.5, 42.0]
export const DEFAULT_CAMERA_TARGET: [number, number, number] = [0.0, 0.8, 0.5]
