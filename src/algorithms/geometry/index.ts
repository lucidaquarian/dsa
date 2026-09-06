import { segmentIntersection } from './segmentIntersection';
import { closestPair } from './closestPair';
import { grahamScan } from './grahamScan';
import { kdRangeQuery } from './kdRangeQuery';
import { jarvisMarch } from './jarvisMarch';
import { monotoneChain } from './monotoneChain';
import { orientationTest } from './orientationTest';
import { pointInPolygon } from './pointInPolygon';
import { rangeTree } from './rangeTree';

export const geometryAlgorithms = [
  orientationTest,
  grahamScan,
  monotoneChain,
  jarvisMarch,
  pointInPolygon,
  segmentIntersection,
  closestPair,
  kdRangeQuery,
  rangeTree,
];
