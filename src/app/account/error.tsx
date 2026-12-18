'use client';

// Segment-level fault boundary: reuses the console's themed RouteError so a
// fault in this route group never reaches the shell or a blank frame.
export { default } from '../error';
