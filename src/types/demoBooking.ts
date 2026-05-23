export type DemoWeekday =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export type DemoClassSlotRule = {
  id: string;
  startTime: string;
  endTime: string;
  classType: string;
  instructor: string;
  ageGroup: string;
  customAudience: string;
  isDraft?: boolean;
};

export type DemoDayRule = {
  enabled: boolean;
  slots: DemoClassSlotRule[];
};

export type DemoBookingConfig = {
  schoolName: string;
  timeZone: string;
  weeklyRules: Record<DemoWeekday, DemoDayRule>;
};

export type DemoActiveFilters = {
  classType: string;
  instructor: string;
  ageGroup: string;
  customAudience: string;
};

export type DemoTimeSlot = {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  classType: string;
  instructor: string;
  ageGroup: string;
  customAudience: string;
};

export type DemoPreferredContact = 'Email' | 'Phone' | 'Text';

export type DemoBookingForm = {
  studentName: string;
  parentOrAdultName: string;
  email: string;
  phone: string;
  age: string;
  experienceLevel: string;
  goal: string;
  preferredContactMethod: DemoPreferredContact;
};

export type DemoBookingRecord = {
  id: string;
  slotId: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  classType: string;
  instructor: string;
  ageGroup: string;
  customAudience: string;
  form: DemoBookingForm;
  createdAt: string;
};

export type DerivedFilterOptions = {
  classTypes: string[];
  instructors: string[];
  ageGroups: string[];
  customAudiences: string[];
};

export type MonthSlotResult = {
  slotsByDate: Record<string, DemoTimeSlot[]>;
  availableDates: Set<string>;
};
