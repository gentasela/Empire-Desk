// The state of data that comes from the backend. Every screen that loads
// data uses this, so it can always show something: never a blank screen.
// - loading: the request is on its way → show a skeleton or "Loading…"
// - error:   the request failed → show a message and a "Try again" button
// - ready:   we have the data (it may be empty → show an "empty" message)
export type LoadState<T> =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };
