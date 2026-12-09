export const AVAILABILITY = [
  { id: 'weekday_morning', label: 'Weekday mornings' }, { id: 'weekday_afternoon', label: 'Weekday afternoons' }, { id: 'weekday_evening', label: 'Weekday evenings' },
  { id: 'weekend_morning', label: 'Weekend mornings' }, { id: 'weekend_afternoon', label: 'Weekend afternoons' }, { id: 'weekend_evening', label: 'Weekend evenings' },
];
export const PLAY_STYLES = [
  { id: 'pickup', label: 'Pickup games' }, { id: 'training', label: 'Training partners' }, { id: 'leagues', label: 'Leagues & tournaments' },
  { id: 'social', label: 'Social & casual' }, { id: 'coaching', label: 'Coaching & lessons' }, { id: 'learning', label: 'Learning a new sport' },
];
export const COMPETITIVE = [
  { id: 'recreational', label: 'Mostly for fun' }, { id: 'competitive', label: 'To compete' }, { id: 'both', label: 'Both' },
];
export const MOTORSPORT = [
  { id: 'cars_and_coffee', label: 'Cars & Coffee' }, { id: 'track_days', label: 'Track days' }, { id: 'karting', label: 'Karting' },
  { id: 'drag', label: 'Drag racing' }, { id: 'autocross', label: 'Autocross' }, { id: 'drifting', label: 'Drifting' },
  { id: 'time_attack', label: 'Time attack' }, { id: 'sim_racing', label: 'Sim racing' },
];
export const label = (list: { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;
