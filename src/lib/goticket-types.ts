// lib/goticket-types.ts
export type PlanTier = 'STARTER' | 'GROWTH' | 'ENTERPRISE';
export type StaffRole = 'BRANCH_STAFF' | 'BRANCH_ADMIN' | 'HQ_ADMIN';
export type StageCode = 'REG' | 'CLN' | 'PHM';
export type VisitType = 'WALK_IN' | 'APPOINTMENT';

export interface StaffSession {
  staff_id: string;
  staff_code: string;
  role: StaffRole;
  org_id: string;
  org_name: string;
  plan_tier: PlanTier;
  branch_id: string | null;
  branch_code: string | null;
  branch_name: string | null;
}

export interface LiveQueueTicket {
  visit_id: string;
  branch_code: string;
  branch_name: string;
  org_name: string;
  brand_primary_hex: string;
  brand_accent_hex: string;
  visit_type: VisitType;
  appointment_ref_code: string | null;
  effective_priority_time: string;
  is_priority: boolean;
  panel_verified: boolean;
  ticket_id: string;
  dept_code: StageCode;
  stage_order: number;
  dept_name_bm: string;
  dept_name_en: string;
  room_name: string | null;
  ticket_no: string;
  status: string;
  is_emergency: boolean;
  reentry_count: number;
  soft_hold_expires_at: string | null;
  patients_ahead: number;
  ewt_stage_mins: number;
  ewt_remaining_stages_mins: number;
  ewt_total_mins: number;
  has_active_emergency: boolean;
  has_avalanche_alert: boolean;
}

export const GOTICKET_SESSION_KEY = 'goticket_staff_session';
