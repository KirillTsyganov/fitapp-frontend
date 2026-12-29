import { createRouter, createWebHistory } from 'vue-router'
import { checkAuthStatus, hasAuthToken, setSessionExpiredHandler } from '@/composables/useAuth.js'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
    },
    {
      path: '/auth/callback',
      name: 'authCallback',
      component: () => import('@/views/AuthCallbackView.vue'),
    },
    // Retire the daily target tracker while preserving links from older versions.
    { path: '/', redirect: '/coach' },
    { path: '/progress', redirect: '/body' },
    { path: '/settings', redirect: '/coach' },
    {
      path: '/coach',
      name: 'coach',
      component: () => import('@/views/CoachView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/flows',
      name: 'coach-flows',
      component: () => import('@/views/FlowsLibraryView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/flows/:id',
      name: 'coach-flow-detail',
      component: () => import('@/views/FlowDetailView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/flows/:id/run',
      name: 'coach-flow-run',
      redirect: (to) => ({ name: 'coach-flow-detail', params: { id: to.params.id } }),
    },
    // Legacy Timed Sequences paths, kept so old bookmarks and history entries land on My Flows.
    { path: '/sequences', redirect: '/flows' },
    { path: '/flow', redirect: '/flows' },
    { path: '/flow/:id', redirect: '/flows' },
    { path: '/pose-sandbox', redirect: '/movement-library' },
    {
      path: '/body',
      name: 'body',
      component: () => import('@/views/BodyView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/exercise',
      name: 'single-exercise',
      component: () => import('@/views/SingleExerciseView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/movement-library',
      name: 'movement-library',
      component: () => import('@/views/MovementLibraryView.vue'),
      meta: { requiresAuth: true },
    },
  ],
})

router.beforeEach(async (to) => {
  if (to.meta.requiresAuth) {
    // Start loading the destination while authentication is in flight, avoiding a serial waterfall.
    const loadView = to.matched.at(-1)?.components?.default
    if (hasAuthToken() && typeof loadView === 'function') Promise.resolve(loadView()).catch(() => {})
    const authenticated = await checkAuthStatus()
    if (!authenticated) {
      // The token is only removed when the server rejects it. If it is still here the server could not be
      // reached, so let the app offer a retry instead of asking the user to sign in again.
      if (hasAuthToken()) throw new Error('Could not reach the server')
      return { name: 'login' }
    }
  }
})

setSessionExpiredHandler(() => {
  router.replace({ name: 'login', query: { error: 'expired' } })
})

export default router
