const shapes = {
  pulse: <path d="M2 13h5l3-9 4 16 3-9h5" strokeWidth="1.9" />,
  cloud: (
    <path d="M7 18h11a4.5 4.5 0 0 0 0-9 6.5 6.5 0 0 0-12.5 1A4.2 4.2 0 0 0 7 18Z" />
  ),
  check: <path d="m4 12 5 5L20 6" strokeWidth="2" />,
  device: <path d="M3 4h18v13H3zM8 21h8m-4-4v4" />,
  sparkle: (
    <path d="M10 3Q11 12 19 12Q11 13 10 22Q9 13 1 12Q9 11 10 3ZM19 1V7M16 4h6" />
  ),
  terminal: <path d="M4 5l7 7-7 7m9 0h7" strokeWidth="2" />,
  bookmark: <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="3" />,
  play: <path d="M6 4l13 8-13 8Z" fill="currentColor" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m16.5 16.5 5 5" />
    </>
  ),
  arrow: <path d="M4 12h16m-7-7 7 7-7 7" strokeWidth="2.25" />,
  right: <path d="m9 6 6 6-6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  git: (
    <>
      <circle cx="6" cy="5" r="2.5" />
      <circle cx="6" cy="19" r="2.5" />
      <circle cx="18" cy="5" r="2.5" />
      <path d="M6 8v8m12-8c0 7-12 1-12 8" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <ellipse cx="12" cy="12" rx="4" ry="9.5" />
      <path d="M3 9h18M3 15h18" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6v6l4 2" />
    </>
  ),
  layers: <path d="m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5" />,
  external: <path d="M6 18 18 6H7m11 0v11" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 17v-6m0-4v.2" />
    </>
  ),
  docs: <path d="M12 6c-3-3-7-3-10-2v15q5-2 10 1 5-3 10-1V4q-5-2-10 2v14" />,
  copy: (
    <>
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2m0-16-2 2M6 18l-2 2" />
    </>
  ),
  moon: <path d="M21 14A9.5 9.5 0 0 1 10 3 9.5 9.5 0 1 0 21 14Z" />,
  close: <path d="m5 5 14 14M5 19 19 5" />,
  link: (
    <path d="M9 15l6-6m-5-2 2-2c6-6 13 1 7 7l-2 2m-3 3-2 2c-6 6-13-1-7-7l2-2" />
  ),
  github: (
    <path
      fill="currentColor"
      stroke="none"
      d="M12 .7a11.5 11.5 0 0 0-3.63 22.4c.58.11.78-.25.78-.55v-2.17c-3.2.69-3.88-1.35-3.88-1.35-.52-1.34-1.28-1.7-1.28-1.7-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.2 1.76 1.2 1.02 1.77 2.7 1.26 3.36.96.1-.74.4-1.25.73-1.54-2.55-.29-5.23-1.27-5.23-5.69 0-1.26.44-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .96-.31 3.16 1.18a10.9 10.9 0 0 1 5.75 0c2.19-1.49 3.15-1.18 3.15-1.18.63 1.59.24 2.76.12 3.05a4.45 4.45 0 0 1 1.18 3.09c0 4.43-2.7 5.4-5.26 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.2.67.79.55A11.5 11.5 0 0 0 12 .7Z"
    />
  ),
};
export default function Icon({
  name,
  size = 19,
}: {
  name: keyof typeof shapes;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes[name]}
    </svg>
  );
}
