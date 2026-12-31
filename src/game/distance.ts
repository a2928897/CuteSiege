/** 角色上場後統一縮放到這個身高。1 身長 = 這個高度。 */
export const BODY_LENGTH = 92;

export interface BodyMetrics {
  /** 1 身寬：正面圖縮放後的寬度。 */
  width: number;
  /** 1 身長：正面圖縮放後的高度。 */
  length: number;
}

export function measureBody(displayWidth: number, displayHeight: number): BodyMetrics {
  return {
    width: displayWidth,
    length: displayHeight || BODY_LENGTH,
  };
}

export function bodiesToPixels(bodies: number, unit: number): number {
  return bodies * unit;
}
