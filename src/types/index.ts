export interface TimeSlot {
  id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
  is_booked: boolean;
  booked_at?: string;
  /** Anonymous profile of whoever booked it: style and IP-approximate place. */
  booked_by?: { discipline: string | null; city: string | null; region: string | null; country: string | null };
}

export interface DayAvailability {
  date: string;
  slots: TimeSlot[];
}

export interface BookingFormData {
  school_name: string;
  /** Optional main style (a key of DISCIPLINES in lib/bookingProof). */
  discipline?: string;
  owner_name: string;
  email: string;
  phone: string;
  num_students: number;
  current_software: string;
  website?: string;
  monthly_trial_volume?: number;
  biggest_challenge?: string;
  sms_opt_in: boolean;
}

export interface BookingConfirmation {
  booking_id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  owner_name: string;
  school_name: string;
  email: string;
}

export interface CalendarDay {
  date: Date;
  dateStr: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  hasSlots: boolean;
  slotCount: number;
  bookedCount?: number;
}
