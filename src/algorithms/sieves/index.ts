import { millerRabin } from './millerRabin';
import { segmentedSieve } from './segmented';
import { sieveOfEratosthenes } from './eratosthenes';
import { trialDivision } from './trialDivision';

export const sieveAlgorithms = [sieveOfEratosthenes, segmentedSieve, trialDivision, millerRabin];
