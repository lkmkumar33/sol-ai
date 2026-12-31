export type EmotionCategory =
  | 'positive'
  | 'negative'
  | 'social'
  | 'cognitive'
  | 'complex'
  | 'neutral'
  | 'conversational';

export interface EmotionSignal {
  emotion: string;
  category: EmotionCategory;
  /** 0 to 1 */
  intensity: number;
  /** 0 to 1 */
  confidence: number;
}

export interface EmotionAnalysis {
  primaryEmotion: EmotionSignal | null;
  secondaryEmotions: EmotionSignal[];
  mixedEmotions: boolean;
  overallIntensity: number;
  confidence: number;
  emotionalTrend: 'improving' | 'declining' | 'stable' | 'changing' | 'unknown';
  needsClarification: boolean;
  /** Words that suggest the person may be in danger. */
  crisis: boolean;
  /** The person asked not to talk about feelings. */
  noFeelingsTalk: boolean;
}
