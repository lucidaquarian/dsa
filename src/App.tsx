import { MotionConfig } from 'motion/react';
import { lazy, Suspense } from 'react';
import {
  createBrowserRouter,
  createMemoryRouter,
  Navigate,
  RouterProvider,
  useLocation,
} from 'react-router';
import { Layout } from '@/components/Layout';
import { AlgorithmPage } from '@/pages/AlgorithmPage';
import { CategoryPage } from '@/pages/CategoryPage';
import { CurriculumPage } from '@/pages/CurriculumPage';
import { GraphEditorPage } from '@/pages/GraphEditorPage';
import { GalleryPage } from '@/pages/GalleryPage';
import { HomePage } from '@/pages/HomePage';
import { SignInPage } from '@/pages/SignInPage';
import { useVisitor } from '@/hooks/useVisitor';

/**
 * The race runs several algorithms at once, so it is the one page that legitimately wants a
 * category's worth of implementations — and the only page that does. Behind `lazy` it costs the
 * reader who opens it and nobody else, the same way `LearnPanel` already works.
 */
const RacePage = lazy(() => import('@/pages/RacePage').then((m) => ({ default: m.RacePage })));

/**
 * The door. Everything the app has lives under it, so a visitor who has not been through it is
 * sent to the sign-in screen with the address they were heading for — a link shared straight to
 * an algorithm page lands on that page once they are in, rather than on the home screen.
 *
 * This is a front door and not a lock, and it is worth being plain about the difference: the
 * site is static files on a CDN, so the check runs in the visitor's own browser and anything
 * served alongside the page can still be fetched directly. It decides where the app opens, not
 * who may read it.
 */
function Gate() {
  const { signedIn } = useVisitor();
  const location = useLocation();
  if (!signedIn) {
    return (
      <Navigate to="/sign-in" replace state={{ from: `${location.pathname}${location.search}` }} />
    );
  }
  return <Layout />;
}

export const routes = [
  { path: '/sign-in', Component: SignInPage },
  {
    path: '/',
    Component: Gate,
    children: [
      { index: true, Component: HomePage },
      { path: 'gallery', Component: GalleryPage },
      {
        path: 'race',
        element: (
          <Suspense fallback={<div className="p-6 text-[15px]">Loading…</div>}>
            <RacePage />
          </Suspense>
        ),
      },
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
