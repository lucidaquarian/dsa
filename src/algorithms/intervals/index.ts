import { activitySelection } from './activitySelection';
import { gasStation } from './gasStation';
import { intervalMerging } from './merge';
import { jumpGame } from './jumpGame';
import { meetingRooms } from './meetingRooms';

export const intervalAlgorithms = [
  intervalMerging,
  activitySelection,
  meetingRooms,
  gasStation,
  jumpGame,
];
