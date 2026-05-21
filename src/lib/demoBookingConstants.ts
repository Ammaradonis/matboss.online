import type { DemoWeekday } from '../types/demoBooking';

export const DEMO_WEEKDAY_ORDER: readonly DemoWeekday[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export const DEMO_WEEKDAY_LABEL: Record<DemoWeekday, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export const DEMO_CLASS_TYPES: readonly string[] = [
  'BJJ',
  'BJJ Fundamentals',
  'BJJ Advanced',
  'Muay Thai',
  'MMA',
  'Wrestling',
  'Karate',
  'Judo',
  'Kids Martial Arts',
  "Women's Self-Defense",
  'Law Enforcement Defensive Tactics',
  'Family Class',
  'Firefighter Conditioning',
] as const;

export const DEMO_AGE_GROUPS: readonly string[] = [
  'Kids',
  'Teens',
  'Adults',
  'Family',
  'All Ages',
] as const;

export const DEMO_CUSTOM_AUDIENCES: readonly string[] = [
  '',
  'Law Enforcement',
  'Women',
  'Firefighters',
  'First Responders',
  'Competitors',
  'Beginners',
] as const;

export const DEMO_US_TIMEZONES: readonly string[] = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
] as const;

export const MONTH_NAMES: readonly string[] = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const MONDAY_FIRST_HEADERS: readonly string[] = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
