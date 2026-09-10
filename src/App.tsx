import { MotionConfig } from 'motion/react';
import { createBrowserRouter, createMemoryRouter, RouterProvider } from 'react-router';
import { Layout } from '@/components/Layout';
import { AlgorithmPage } from '@/pages/AlgorithmPage';
import { CategoryPage } from '@/pages/CategoryPage';
import { CurriculumPage } from '@/pages/CurriculumPage';
import { GraphEditorPage } from '@/pages/GraphEditorPage';
import { GalleryPage } from '@/pages/GalleryPage';
import { HomePage } from '@/pages/HomePage';
import { RacePage } from '@/pages/RacePage';

export const routes = [
  {
    path: '/',
    Component: Layout,
    children: [
      { index: true, Component: HomePage },
      { path: 'gallery', Component: GalleryPage },
      { path: 'race', Component: RacePage },
      { path: 'curriculum', Component: CurriculumPage },
      { path: 'graph-editor', Component: GraphEditorPage },
      // Static paths outrank dynamic ones in react-router's ranking, so `/race` and the
      // rest still match their own routes rather than being read as a category.
      { path: ':category', Component: CategoryPage },
      { path: ':category/:algorithmId', Component: AlgorithmPage },
    ],
  },
];

interface AppProps {
  /** Test hook: render with an in-memory router at this path. */
  initialPath?: string;
}

export function App({ initialPath }: AppProps) {
  const router =
    initialPath !== undefined
      ? createMemoryRouter(routes, { initialEntries: [initialPath] })
      : createBrowserRouter(routes, { basename: import.meta.env.BASE_URL.replace(/\/$/, '') });
  return (
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  );
}
