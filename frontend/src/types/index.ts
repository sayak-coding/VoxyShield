export type DetectionLabel = 'human' | 'ai_generated'

export interface DetectionResult {
  id: string
  label: DetectionLabel
  confidence: number
  cnn_score: number | null
  svm_score: number | null
  ensemble_score: number
  processing_ms: number
  filename: string | null
  duration_seconds: number | null
  created_at: string
  shap_values?: ShapValues | null
  feature_importance?: FeatureImportance | null
}

export interface ShapValues {
  top_features: Array<{ name: string; value: number }>
}

// src/types/index.ts (or wherever DetectionResult is defined)

export interface FeatureImportance {
  mfcc_weights: { coeff: number; weight: number }[]
  spectral?: {
    harmonic_consistency: number
    formant_naturalness: number
    spectral_flatness: number
    freq_envelope_corr: number
    spectral_rolloff: number
  }
  temporal?: {
    pitch_variation: number
    speaking_rate: number
    pause_patterns: number
    micro_timing_jitter: number
    temporal_energy_var: number
  }
  prosodic?: {
    intonation_naturalness: number
    rhythm_consistency: number
    stress_patterns: number
    sentence_f0: number
    breath_group_timing: number
  }
  artifacts?: {
    glitch_patterns: number
    unnatural_transitions: number
    noise_floor_anomaly: number
    phase_discontinuity: number
    vocoder_fingerprint: number
  }
}

export interface DetectionListItem {
  id: string
  label: DetectionLabel
  confidence: number
  filename: string | null
  duration_seconds: number | null
  processing_ms: number | null
  status: string
  created_at: string
  cnn_score?: number
  svm_score?: number
  ensemble_score?: number
}

export interface DetectionListResponse {
  items: DetectionListItem[]
  total: number
  page: number
  page_size: number
  has_next: boolean
}

export interface DetectionStats {
  total: number
  human_count: number
  ai_count: number
  ai_percentage: number
  avg_confidence: number
  avg_processing_ms: number
}

export interface JobStatus {
  job_id: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  progress?: number
  result?: DetectionResult
  error?: string
  created_at?: string
  completed_at?: string
}

export interface ApiError {
  detail: string
  code: string
}
