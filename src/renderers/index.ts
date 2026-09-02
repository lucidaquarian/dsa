import type { ComponentType } from 'react';
import type { TracedKind } from '@/engine/trace';
import { ArrayRenderer } from './ArrayRenderer';
import type { RendererProps } from './types';

export const RENDERERS: { [K in TracedKind]: ComponentType<RendererProps<K>> } = {
  array: ArrayRenderer,
};

export type { RendererProps } from './types';
