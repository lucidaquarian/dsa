import { segmentIntersection } from './segmentIntersection';
import { grahamScan } from './grahamScan';
import { jarvisMarch } from './jarvisMarch';
import { monotoneChain } from './monotoneChain';
import { orientationTest } from './orientationTest';
import { pointInPolygon } from './pointInPolygon';

export const geometryAlgorithms = [
  orientationTest,
  grahamScan,
  monotoneChain,
  jarvisMarch,
  pointInPolygon,
  segmentIntersection,
];
